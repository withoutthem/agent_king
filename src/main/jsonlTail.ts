import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { obj, type Json } from './json';

/** 한 번에 읽는 크기 */
const CHUNK = 4 * 1024 * 1024;
/** 처음 읽을 때 큰 기록은 끝에서 이만큼만 읽는다 — 수십 MB 기록을 통째로 읽지 않게 */
const FIRST_READ_LIMIT = 8 * 1024 * 1024;
/** 끝만 읽을 때 앞머리도 이만큼 따로 읽는다 — 첫 명령(/start …)이 앞에 있다 */
const HEAD_LIMIT = 512 * 1024;

const NEWLINE = 0x0a;
const EMPTY = Buffer.alloc(0);

export interface TailRead {
  /** 파일이 줄어(새로 쓰여) 처음부터 다시 읽었다 — 쌓아 둔 상태를 버려야 한다 */
  reset: boolean;
  /** 끝만 읽을 때 따로 읽은 앞머리 줄. 끝부터 읽지 않았으면 빈 배열 */
  head: Json[];
  /** 지난번 뒤로 덧붙은 줄 */
  entries: Json[];
}

const parseLine = (line: Buffer): Json | null => {
  try {
    return obj(JSON.parse(line.toString('utf8')));
  } catch {
    return null; // 쓰는 중인 줄 · 깨진 줄은 건너뛴다
  }
};

/** buffer 를 줄로 나눠 읽는다. 마지막 줄바꿈 뒤 조각은 돌려준다 */
const splitLines = (buffer: Buffer, into: Json[]): Buffer => {
  let start = 0;
  let newline: number;
  while ((newline = buffer.indexOf(NEWLINE, start)) !== -1) {
    const entry = parseLine(buffer.subarray(start, newline));
    if (entry) into.push(entry);
    start = newline + 1;
  }
  return buffer.subarray(start);
};

/** 끝에 줄이 덧붙는 JSONL 파일(대화 기록)을 지난번 읽은 곳부터 이어 읽는다 */
export class JsonlTail {
  private offset = 0;
  /** 아직 줄바꿈이 안 온 마지막 조각 */
  private rest: Buffer = EMPTY;
  /** 파일 중간부터 읽기 시작해 첫 줄이 잘려 있다 */
  private skipPartialLine = false;
  private started = false;
  readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  read(): TailRead {
    const result: TailRead = { reset: false, head: [], entries: [] };
    const size = statSync(this.path).size;

    if (size < this.offset) {
      this.offset = 0;
      this.rest = EMPTY;
      this.started = false;
      result.reset = true;
    }
    if (!this.started) {
      this.started = true;
      if (size > FIRST_READ_LIMIT) {
        result.head = this.readHead();
        this.offset = size - FIRST_READ_LIMIT;
        this.skipPartialLine = true;
      }
    }

    const fd = openSync(this.path, 'r');
    try {
      while (this.offset < size) {
        const chunk = Buffer.alloc(Math.min(CHUNK, size - this.offset));
        const read = readSync(fd, chunk, 0, chunk.length, this.offset);
        if (read === 0) break;
        this.offset += read;

        let data = Buffer.concat([this.rest, chunk.subarray(0, read)]);
        if (this.skipPartialLine) {
          const newline = data.indexOf(NEWLINE);
          if (newline === -1) {
            this.rest = EMPTY;
            continue;
          }
          data = data.subarray(newline + 1);
          this.skipPartialLine = false;
        }
        // 남은 조각은 복사해 둔다 — subarray 로 두면 4MB 읽기 버퍼 전체가 다음 읽기까지 붙잡힌다
        this.rest = Buffer.from(splitLines(data, result.entries));
      }
    } finally {
      closeSync(fd);
    }
    return result;
  }

  private readHead(): Json[] {
    const fd = openSync(this.path, 'r');
    try {
      const buffer = Buffer.alloc(HEAD_LIMIT);
      const read = readSync(fd, buffer, 0, HEAD_LIMIT, 0);
      const head: Json[] = [];
      splitLines(buffer.subarray(0, read), head); // 끝의 잘린 조각은 버린다
      return head;
    } finally {
      closeSync(fd);
    }
  }
}
