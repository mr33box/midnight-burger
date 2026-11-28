declare module 'node:sqlite' {
  export class StatementSync {
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
  }

  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module 'node:crypto' {
  export interface Argon2Options {
    message: string | Buffer;
    nonce: Buffer;
    parallelism: number;
    memory: number;
    passes: number;
    tagLength: number;
  }
  export function argon2Sync(
    algorithm: 'argon2id' | 'argon2i' | 'argon2d',
    options: Argon2Options
  ): Buffer;
}
