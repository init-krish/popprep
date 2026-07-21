importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs');
importScripts('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd');
importScripts('https://cdn.jsdelivr.net/npm/@tensorflow-models/face-landmarks-detection');

let cocoModel = null;
let faceDetector = null;

async function initModels() {
  try {
    await tf.setBackend('webgl');
    await tf.ready();
    
    postMessage({ type: 'STATUS', msg: 'Loading COCO-SSD (Objects)...' });
    cocoModel = await cocoSsd.load();
    
    postMessage({ type: 'STATUS', msg: 'Loading Face Mesh (Iris)...' });
    const model = faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh;
    const detectorConfig = {
      runtime: 'tfjs',
      refineLandmarks: true, // Critical for 468 points + Iris tracking
      maxFaces: 3
    };
    faceDetector = await faceLandmarksDetection.createDetector(model, detectorConfig);
    
    postMessage({ type: 'READY' });
  } catch(err) {
    postMessage({ type: 'ERROR', error: err.message });
  }
}

self.onmessage = async (e) => {
  if (e.data.type === 'INIT') {
    await initModels();
  } else if (e.data.type === 'DETECT') {
    if (!cocoModel || !faceDetector) return;
    try {
      const imgData = e.data.imageData;
      
      // Face Mesh (runs every frame)
      const faces = await faceDetector.estimateFaces(imgData);
      
      // COCO-SSD (runs every 10th frame to save massive GPU cycles)
      let objects = [];
      if (e.data.frameId % 10 === 0) {
        objects = await cocoModel.detect(imgData);
      }
      
      postMessage({ type: 'RESULT', faces, objects, frameId: e.data.frameId });
    } catch(err) {
      // silent fail for individual frames
    }
  }
};
