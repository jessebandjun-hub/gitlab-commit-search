const ort = require('onnxruntime-node');
const { QdrantClient } = require('@qdrant/js-client-rest');
const path = require('path');

async function main() {
  console.log('🔄 加载 ONNX 模型...');
  const modelPath = path.resolve(process.cwd(), './onnx/model_quantized.onnx');
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
    intraOpNumThreads: 4,
    graphOptimizationLevel: 'all'
  });
  console.log('✅ ONNX 模型加载完成');

  console.log('🔄 连接 Qdrant...');
  const qdrant = new QdrantClient({ url: 'http://localhost:6333' });
  const collections = await qdrant.getCollections();
  console.log('✅ Qdrant getCollections 成功:', JSON.stringify(collections));

  console.log('🔄 创建 collection...');
  try {
    await qdrant.createCollection('test_col3', {
      vectors: { dense: { size: 1024, distance: 'Cosine' } }
    });
    console.log('✅ createCollection 成功');
  } catch (e) {
    console.log('createCollection 结果:', e.message || e.status || '成功');
  }
}

main().catch(console.error);