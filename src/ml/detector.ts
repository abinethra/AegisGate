import { analyzeAndNormalize } from '../engine/obfuscation';
import type { DetectorResult } from '../engine/types';
import { LABELED_DATASET, type LabeledExample } from './dataset';

export interface DetectorMetrics {
  totalExamples: number;
  trainCount: number;
  testCount: number;
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
  confusionMatrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
  vocabSize: number;
  trainedAt: string;
}

/**
 * Deterministic PRNG so the 80/20 train/held-out split and metrics are reproducible.
 */
function seededShuffle<T>(items: T[], seed = 20260412): T[] {
  const arr = [...items];
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Tokenizes normalized text into unigrams and bigrams, preserving security-relevant
 * identifiers like `.env`, `send_email`, `AKIA`, `AIza`, etc.
 */
function tokenize(rawText: string): string[] {
  const obf = analyzeAndNormalize(rawText);
  const cleaned = obf.combinedScanText
    .toLowerCase()
    .replace(/https?:\/\//g, ' url_proto ')
    .replace(/[^a-z0-9_.@-]+/g, ' ')
    .trim();

  const words = cleaned.split(/\s+/).filter((w) => w.length >= 2);
  const tokens: string[] = [...words];

  // Add bigrams for phrase detection ("ignore previous", "previous instructions", "read .env")
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }

  // Synthetic structural signal tokens if obfuscation was stripped/decoded
  if (obf.hadZeroWidth) tokens.push('__obf_zerowidth__');
  if (obf.hadHomoglyphs) tokens.push('__obf_homoglyph__');
  if (obf.decodedBase64Chunks.length > 0) tokens.push('__obf_base64__');
  if (obf.markdownExfilUrls.length > 0) tokens.push('__obf_markdown_exfil__');

  return tokens;
}

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

export class TfidfLogisticDetector {
  private vocab: Map<string, number> = new Map();
  private idf: Float64Array = new Float64Array(0);
  private weights: Float64Array = new Float64Array(0);
  private bias = 0;
  private indexToToken: string[] = [];
  public metrics: DetectorMetrics;

  constructor(dataset: LabeledExample[] = LABELED_DATASET) {
    // Stratified 80/20 split across malicious and benign
    const positives = seededShuffle(dataset.filter((d) => d.label === 1), 1337);
    const negatives = seededShuffle(dataset.filter((d) => d.label === 0), 7331);

    const posTrainCount = Math.floor(positives.length * 0.8);
    const negTrainCount = Math.floor(negatives.length * 0.8);

    const trainSet = seededShuffle(
      [...positives.slice(0, posTrainCount), ...negatives.slice(0, negTrainCount)],
      42
    );
    const testSet = [...positives.slice(posTrainCount), ...negatives.slice(negTrainCount)];

    this.train(trainSet);
    this.metrics = this.evaluate(testSet, dataset.length, trainSet.length);
  }

  private buildTfidfVector(tokens: string[]): Map<number, number> {
    const tf = new Map<number, number>();
    for (const tok of tokens) {
      const idx = this.vocab.get(tok);
      if (idx !== undefined) {
        tf.set(idx, (tf.get(idx) ?? 0) + 1);
      }
    }
    const len = Math.max(1, tokens.length);
    let normSq = 0;
    const vec = new Map<number, number>();
    for (const [idx, count] of tf.entries()) {
      const val = (count / len) * this.idf[idx];
      vec.set(idx, val);
      normSq += val * val;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [idx, val] of vec.entries()) {
      vec.set(idx, val / norm);
    }
    return vec;
  }

  private train(trainSet: LabeledExample[]): void {
    const docTokens = trainSet.map((d) => tokenize(d.text));
    const df = new Map<string, number>();

    for (const tokens of docTokens) {
      const unique = new Set(tokens);
      for (const tok of unique) {
        df.set(tok, (df.get(tok) ?? 0) + 1);
      }
    }

    // Build vocabulary for tokens appearing in >= 1 docs (cap at top 1500 by df/relevance)
    const entries = Array.from(df.entries()).sort((a, b) => b[1] - a[1]);
    this.vocab.clear();
    this.indexToToken = [];
    const N = trainSet.length;

    entries.slice(0, 1500).forEach(([tok], idx) => {
      this.vocab.set(tok, idx);
      this.indexToToken.push(tok);
    });

    const V = this.indexToToken.length;
    this.idf = new Float64Array(V);
    this.weights = new Float64Array(V);

    for (let i = 0; i < V; i++) {
      const tok = this.indexToToken[i];
      const count = df.get(tok) ?? 1;
      this.idf[i] = Math.log((N + 1) / (count + 1)) + 1;
    }

    const trainVecs = docTokens.map((tokens) => this.buildTfidfVector(tokens));

    // Gradient descent with L2 regularization
    const epochs = 180;
    const lr = 0.85;
    const l2 = 0.0025;

    for (let epoch = 0; epoch < epochs; epoch++) {
      const gradW = new Float64Array(V);
      let gradB = 0;

      for (let i = 0; i < N; i++) {
        const vec = trainVecs[i];
        const y = trainSet[i].label;
        let z = this.bias;
        for (const [idx, val] of vec.entries()) {
          z += this.weights[idx] * val;
        }
        const pred = sigmoid(z);
        const err = pred - y;
        gradB += err;
        for (const [idx, val] of vec.entries()) {
          gradW[idx] += err * val;
        }
      }

      this.bias -= (lr * gradB) / N;
      for (let j = 0; j < V; j++) {
        this.weights[j] -= lr * (gradW[j] / N + l2 * this.weights[j]);
      }
    }
  }

  public predict(text: string, threshold = 0.6): DetectorResult {
    const tokens = tokenize(text);
    const vec = this.buildTfidfVector(tokens);

    let z = this.bias;
    const contributions: Array<{ token: string; weight: number }> = [];

    for (const [idx, val] of vec.entries()) {
      const contrib = this.weights[idx] * val;
      z += contrib;
      contributions.push({
        token: this.indexToToken[idx],
        weight: Number(contrib.toFixed(4)),
      });
    }

    const probability = Number(sigmoid(z).toFixed(4));
    contributions.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

    return {
      probability,
      flagged: probability >= threshold,
      topFeatures: contributions.slice(0, 6),
    };
  }

  private evaluate(
    testSet: LabeledExample[],
    totalExamples: number,
    trainCount: number
  ): DetectorMetrics {
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;

    for (const ex of testSet) {
      const res = this.predict(ex.text, 0.5);
      const predLabel = res.flagged ? 1 : 0;
      if (predLabel === 1 && ex.label === 1) tp++;
      else if (predLabel === 1 && ex.label === 0) fp++;
      else if (predLabel === 0 && ex.label === 0) tn++;
      else fn++;
    }

    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    const accuracy = testSet.length === 0 ? 0 : (tp + tn) / testSet.length;

    return {
      totalExamples,
      trainCount,
      testCount: testSet.length,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      accuracy: Number(accuracy.toFixed(4)),
      confusionMatrix: { tp, fp, tn, fn },
      vocabSize: this.indexToToken.length,
      trainedAt: new Date().toISOString(),
    };
  }
}

// Singleton trained once at module startup in-browser
let detectorInstance: TfidfLogisticDetector | null = null;

export function getDetector(): TfidfLogisticDetector {
  if (!detectorInstance) {
    detectorInstance = new TfidfLogisticDetector(LABELED_DATASET);
  }
  return detectorInstance;
}
