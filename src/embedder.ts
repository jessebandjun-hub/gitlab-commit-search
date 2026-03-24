import { AutoTokenizer, env } from '@xenova/transformers';
import * as ort from 'onnxruntime-node';
import * as path from 'path';

env.allowRemoteModels = false;
env.localModelPath = path.resolve(process.cwd(), './models');

export interface EmbeddingResult {
  dense: number[];
  sparse: {
    indices: number[];
    values: number[];
  };
}

export class BgeM3Embedder {
  private session: ort.InferenceSession | null = null;
  private tokenizer: any = null;
  private modelPath: string;

  constructor(modelPath: string = './onnx/model_quantized.onnx') {
    this.modelPath = modelPath;
  }

  async init(): Promise<void> {
    if (this.session) {
      return;
    }

    console.log('🔄 正在加载 BGE-M3 int8 ONNX 模型...');

    this.tokenizer = await AutoTokenizer.from_pretrained('bge-m3', {
      local_files_only: true,
    });

    this.session = await ort.InferenceSession.create(this.modelPath, {
      executionProviders: ['cpu'],
      intraOpNumThreads: 1,
      graphOptimizationLevel: 'all'
    });

    console.log('✅ BGE-M3 int8 加载完成');
  }

  async embed(text: string): Promise<EmbeddingResult> {
    if (!this.session || !this.tokenizer) {
      throw new Error('Embedder not initialized. Call init() first.');
    }

    const encoded = await this.tokenizer([text], {
      padding: true,
      truncation: true,
      max_length: 512,
      return_tensors: 'pt'
    });

    const inputIds = encoded.input_ids.data as BigInt64Array;
    const attentionMask = encoded.attention_mask.data as BigInt64Array;

    const inputIdsTensor = new ort.Tensor('int64', inputIds, [1, inputIds.length]);
    const attentionMaskTensor = new ort.Tensor('int64', attentionMask, [1, attentionMask.length]);

    const feeds: Record<string, ort.Tensor> = {
      input_ids: inputIdsTensor,
      attention_mask: attentionMaskTensor
    };

    const output = await this.session.run(feeds);
    const outputValues = Object.values(output);

    const denseData = outputValues[0].data as Float32Array;
    const sparseData = outputValues[1].data as Float32Array;

    const dense = Array.from(denseData);
    const sparse = this.processSparse(sparseData, inputIds);

    return { dense, sparse };
  }

  private processSparse(tokenWeights: Float32Array, inputIds: BigInt64Array): { indices: number[]; values: number[] } {
    const result: { [key: string]: number } = {};
    const unused = new Set([101n, 102n, 0n, 100n]);

    for (let i = 0; i < tokenWeights.length; i++) {
      const w = tokenWeights[i];
      const idx = inputIds[i];

      if (!unused.has(idx) && w > 0) {
        const key = idx.toString();
        if (!result[key] || w > result[key]) {
          result[key] = w;
        }
      }
    }

    const indices = Object.keys(result).map(Number);
    const values = indices.map(k => result[k.toString()]);

    return { indices, values };
  }
}