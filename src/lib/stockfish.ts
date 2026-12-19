import type { EngineEval } from '../types';

type EvalCallback = (ev: EngineEval) => void;

class BrowserStockfish {
  private worker: Worker | null = null;
  private ready = false;
  private initializing = false;
  private failed = false;
  private currentCb: EvalCallback | null = null;
  private currentTurn: 'w' | 'b' = 'w';
  private latestEval: EngineEval = { cp: null, mate: null, depth: 0, bestMove: null };

  async init(): Promise<boolean> {
    if (this.ready) return true;
    if (this.failed || this.initializing) return false;
    this.initializing = true;

    try {
      const res = await fetch('/stockfish/manifest.json');
      if (!res.ok) throw new Error('Stockfish manifest not built yet');
      const { workerFile } = (await res.json()) as { workerFile: string };

      return await new Promise<boolean>((resolve) => {
        const w = new Worker(workerFile);
        this.worker = w;
        const timeout = setTimeout(() => {
          this.failed = true;
          this.initializing = false;
          resolve(false);
        }, 8000);

        w.onmessage = (e: MessageEvent<string>) => {
          const line = String(e.data || '');
          if (line.includes('uciok')) {
            w.postMessage('setoption name Threads value 1');
            w.postMessage('isready');
          } else if (line.includes('readyok') && !this.ready) {
            clearTimeout(timeout);
            this.ready = true;
            this.initializing = false;
            resolve(true);
          } else {
            this.parseLine(line);
          }
        };

        w.onerror = () => {
          clearTimeout(timeout);
          this.failed = true;
          this.initializing = false;
          resolve(false);
        };

        w.postMessage('uci');
      });
    } catch {
      this.failed = true;
      this.initializing = false;
      return false;
    }
  }

  private parseLine(line: string) {
    if (!this.currentCb) return;

    if (line.startsWith('info ') && line.includes(' score ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);

      const sign = this.currentTurn === 'w' ? 1 : -1;
      const depth = depthMatch ? parseInt(depthMatch[1], 10) : this.latestEval.depth;

      if (mateMatch) {
        this.latestEval = {
          cp: null,
          mate: parseInt(mateMatch[1], 10) * sign,
          depth,
          bestMove: pvMatch ? pvMatch[1] : this.latestEval.bestMove,
        };
        this.currentCb({ ...this.latestEval });
      } else if (cpMatch) {
        this.latestEval = {
          cp: parseInt(cpMatch[1], 10) * sign,
          mate: null,
          depth,
          bestMove: pvMatch ? pvMatch[1] : this.latestEval.bestMove,
        };
        this.currentCb({ ...this.latestEval });
      }
    } else if (line.startsWith('bestmove ')) {
      const bm = line.split(' ')[1];
      if (bm && bm !== '(none)') {
        this.latestEval = { ...this.latestEval, bestMove: bm };
        this.currentCb({ ...this.latestEval });
      }
    }
  }

  async analyze(fen: string, depth: number, onEval: EvalCallback): Promise<void> {
    const ok = await this.init();
    if (!ok || !this.worker) return;
    this.worker.postMessage('stop');
    this.currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.latestEval = { cp: null, mate: null, depth: 0, bestMove: null };
    this.currentCb = onEval;
    this.worker.postMessage(`position fen ${fen}`);
    this.worker.postMessage(`go depth ${depth}`);
  }

  stop() {
    if (this.worker && this.ready) {
      this.worker.postMessage('stop');
    }
    this.currentCb = null;
  }
}

export const stockfishEngine = new BrowserStockfish();
