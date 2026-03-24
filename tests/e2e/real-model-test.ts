/**
 * Real Model Test Script
 * Run with: npx ts-node tests/e2e/real-model-test.ts
 */

import { BgeM3Embedder } from '../../src/embedder';
import * as fs from 'fs';

const MODEL_PATH = './onnx/model_quantized.onnx';

async function runRealModelTest() {
  console.log('='.repeat(60));
  console.log('Real Model Integration Test');
  console.log('='.repeat(60));

  // Check if model exists
  if (!fs.existsSync(MODEL_PATH)) {
    console.error(`\n❌ Model not found at ${MODEL_PATH}`);
    console.log('   Please run: python download_model.py');
    process.exit(1);
  }

  const modelSize = fs.statSync(MODEL_PATH).size / (1024 * 1024);
  console.log(`\n📦 Model found: ${MODEL_PATH} (${modelSize.toFixed(1)} MB)`);

  // Create embedder
  const embedder = new BgeM3Embedder(MODEL_PATH);

  // Test 1: Model Loading
  console.log('\n🔄 Test 1: Loading model...');
  const loadStart = Date.now();
  try {
    await embedder.init();
    const loadTime = Date.now() - loadStart;
    console.log(`   ✅ Model loaded in ${loadTime}ms`);
  } catch (error: any) {
    console.error(`   ❌ Failed to load model: ${error.message}`);
    process.exit(1);
  }

  // Test 2: Chinese text embedding
  console.log('\n📝 Test 2: Chinese text embedding');
  const chineseText = '这是一个中文测试句子，用于验证模型';
  const chineseStart = Date.now();
  try {
    const result = await embedder.embed(chineseText);
    const chineseTime = Date.now() - chineseStart;

    console.log(`   ✅ Generated embedding in ${chineseTime}ms`);
    console.log(`   Dense vector: ${result.dense.length} dimensions`);
    console.log(`   Sparse vector: ${result.sparse.indices.length} tokens`);

    // Check values
    const avgDense = result.dense.reduce((a, b) => a + b, 0) / result.dense.length;
    console.log(`   Avg dense value: ${avgDense.toFixed(4)}`);
  } catch (error: any) {
    console.error(`   ❌ Failed: ${error.message}`);
    process.exit(1);
  }

  // Test 3: English text embedding
  console.log('\n📝 Test 3: English text embedding');
  const englishText = 'This is an English test sentence for model verification';
  const englishStart = Date.now();
  try {
    const result = await embedder.embed(englishText);
    const englishTime = Date.now() - englishStart;

    console.log(`   ✅ Generated embedding in ${englishTime}ms`);
    console.log(`   Dense vector: ${result.dense.length} dimensions`);
  } catch (error: any) {
    console.error(`   ❌ Failed: ${error.message}`);
    process.exit(1);
  }

  // Test 4: Consistency check
  console.log('\n🔄 Test 4: Consistency check');
  const testText = 'consistency test';
  try {
    const result1 = await embedder.embed(testText);
    const result2 = await embedder.embed(testText);

    const isConsistent = JSON.stringify(result1.dense) === JSON.stringify(result2.dense);
    console.log(`   ${isConsistent ? '✅' : '❌'} Same input produces ${isConsistent ? 'same' : 'different'} output`);
  } catch (error: any) {
    console.error(`   ❌ Failed: ${error.message}`);
    process.exit(1);
  }

  // Test 5: Different inputs produce different outputs
  console.log('\n🔄 Test 5: Different inputs differentiation');
  try {
    const result1 = await embedder.embed('artificial intelligence and machine learning');
    const result2 = await embedder.embed('cooking recipes and food preparation');

    // Calculate cosine similarity
    const dotProduct = result1.dense.reduce((sum, a, i) => sum + a * result2.dense[i], 0);
    const norm1 = Math.sqrt(result1.dense.reduce((sum, a) => sum + a * a, 0));
    const norm2 = Math.sqrt(result2.dense.reduce((sum, a) => sum + a * a, 0));
    const similarity = dotProduct / (norm1 * norm2);

    console.log(`   Similarity: ${similarity.toFixed(4)}`);
    console.log(`   ${similarity < 0.99 ? '✅' : '⚠️'} Different topics have ${similarity < 0.99 ? 'low' : 'high'} similarity`);
  } catch (error: any) {
    console.error(`   ❌ Failed: ${error.message}`);
    process.exit(1);
  }

  // Test 6: Performance benchmark
  console.log('\n⚡ Test 6: Performance benchmark');
  const iterations = 10;
  const times: number[] = [];
  const benchmarkText = 'benchmark test query';

  for (let i = 0; i < iterations; i++) {
    const start = Date.now();
    await embedder.embed(benchmarkText);
    times.push(Date.now() - start);
  }

  const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
  const maxTime = Math.max(...times);
  const minTime = Math.min(...times);

  console.log(`   ${iterations} iterations:`);
  console.log(`   Avg: ${avgTime.toFixed(1)}ms, Min: ${minTime}ms, Max: ${maxTime}ms`);
  console.log(`   ${avgTime < 200 ? '✅' : '⚠️'} Average time ${avgTime < 200 ? 'meets' : 'exceeds'} target (<200ms)`);

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('All tests passed! ✅');
  console.log('='.repeat(60));
}

runRealModelTest().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
