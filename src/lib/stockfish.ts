import type { EngineEval } from '../types';

type EvalCallback = (ev: EngineEval) => void;

interface PendingSearch {
  id: number;
  fen: string;
  depth: number;
  onEval: EvalCallback;
}

class BrowserStockfish {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private initPromise: Promise<boolean> | null = null;

  private searchSeq = 0;
  private activeSearchId = 0;
  private waitingForReadyOk = false;
  private pendingSearch: PendingSearch | null = null;
  private currentCb: EvalCallback | null = null;
  private currentTurn: 'w' | 'b' = 'w';
  private latestEval: EngineEval = { cp: null, mate: null, depth: 0, bestMove: null };

  init(): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.failed) return Promise.resolve(false);
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const res = await fetch('/stockfish/manifest.json');
        if (!res.ok) throw new Error(`Stockfish manifest HTTP ${res.status}`);
        const { workerFile } = (await res.json()) as { workerFile: string };

        return await new Promise<boolean>((resolve) => {
          const w = new Worker(workerFile);
          this.worker = w;
          let settled = false;

          const timeout = window.setTimeout(() => {
            if (settled) return;
            settled = true;
            this.failed = true;
            console.warn('[stockfish] Worker init timed out');
            resolve(false);
          }, 15000);

          w.onmessage = (e: MessageEvent<string>) => {
            const raw = String(e.data || '');
            for (const line of raw.split(/\r?\n/)) {
              if (!line) continue;
              if (!this.ready) {
                if (line.includes('uciok')) {
                  w.postMessage('isready');
                } else if (line.includes('readyok')) {
                  if (!settled) {
                    settled = true;
                    window.clearTimeout(timeout);
                    this.ready = true;
                    resolve(true);
                  }
                }
              } else {
                this.handleWorkerLine(line);
              }
            }
          };

          w.onerror = (err) => {
            console.warn('[stockfish] Worker error:', err);
            if (!settled) {
              settled = true;
              window.clearTimeout(timeout);
              this.failed = true;
              resolve(false);
            }
          };

          w.postMessage('uci');
        });
      } catch (err) {
        console.warn('[stockfish] Init failed:', err);
        this.failed = true;
        return false;
      }
    })();

    return this.initPromise;
  }

  private handleWorkerLine(line: string) {
    if (line === 'readyok') {
      if (this.waitingForReadyOk) {
        this.waitingForReadyOk = false;
        this.launchPendingIfAny();
      }
      return;
    }

    // Ignore stale info lines while stopping a previous search
    if (this.waitingForReadyOk || !this.currentCb) return;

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

  private launchPendingIfAny() {
    if (!this.worker || !this.pendingSearch) return;
    const req = this.pendingSearch;
    this.pendingSearch = null;
    if (req.id !== this.activeSearchId) return;

    this.currentTurn = req.fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.latestEval = { cp: null, mate: null, depth: 0, bestMove: null };
    this.currentCb = req.onEval;
    this.worker.postMessage(`position fen ${req.fen}`);
    this.worker.postMessage(`go depth ${req.depth}`);
  }

  async analyze(fen: string, depth: number, onEval: EvalCallback): Promise<void> {
    const myId = ++this.searchSeq;
    this.activeSearchId = myId;
    this.pendingSearch = { id: myId, fen, depth, onEval };
    this.currentCb = null;

    const ok = await this.init();
    if (!ok || !this.worker) return;
    // Another newer analyze() or stop() superseded us while init() was awaiting
    if (myId !== this.activeSearchId) return;

    this.waitingForReadyOk = true;
    this.worker.postMessage('stop');
    this.worker.postMessage('isready');
  }

  stop() {
    this.activeSearchId = ++this.searchSeq;
    this.pendingSearch = null;
    this.currentCb = null;
    if (this.worker && this.ready) {
      this.worker.postMessage('stop');
    }
  }
}

export const stockfishEngine = new BrowserStockfish();
