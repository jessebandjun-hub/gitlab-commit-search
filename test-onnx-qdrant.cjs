const { QdrantClient } = require('@qdrant/js-client-rest');
const ort = require('onnxruntime-node');
const { AutoTokenizer, env } = require('@xenova/transformers');

async function test() {
  console.log('1. 创建 Qdrant 客户端');
  const qdrant = new QdrantClient({ url: 'http://localhost:7333' });

  console.log('2. 测试 Qdrant 连接');
  const r = await qdrant.getCollections();
  console.log('   Qdrant 连接成功');

  console.log('3. 加载 tokenizer');
  env.localModelPath = './models';
  env.allowRemoteModels = false;
  const tokenizer = await AutoTokenizer.from_pretrained('bge-m3');
  console.log('   Tokenizer 加载成功');

  console.log('4. 加载 ONNX 模型');
  const session = await ort.InferenceSession.create('./onnx/model_quantized.onnx', {
    executionProviders: ['cpu'],
    intraOpNumThreads: 1,
    graphOptimizationLevel: 'all'
  });
  console.log('   ONNX 模型加载成功');

  console.log('5. 测试 tokenizer');
  const encoded = await tokenizer(['test text']);
  console.log('   Tokenizer 测试成功');

  console.log('6. 再次测试 Qdrant 连接');
  try {
    const r2 = await qdrant.getCollections();
    console.log('   Qdrant 连接成功:', JSON.stringify(r2));
  } catch (e) {
    console.log('   Qdrant 连接失败:', e.message);
  }
}

test().catch(console.error);