const VERSION = '0.10.32';
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VERSION;
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';
let tasks;

async function getTasks() {
  const { FilesetResolver, FaceLandmarker, ImageSegmenter } = await import(CDN + '/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(CDN + '/wasm');
  return Promise.allSettled([
    FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODELS + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task' }, numFaces: 1, runningMode: 'IMAGE' }),
    ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODELS + 'image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite' }, runningMode:'IMAGE', outputCategoryMask:true, outputConfidenceMasks:false })
  ]);
}

export async function detectFeatures(image) {
  tasks ??= getTasks().catch(error => { tasks = null; throw error; });
  const [faceTask, hairTask] = await tasks;
  const result = { eyes: [], focus: null, hair: null };
  if (faceTask.status === 'fulfilled') {
    const face = faceTask.value.detect(image).faceLandmarks[0];
    if (face) {
      result.focus = { x:face[1].x, y:face[1].y };
      result.eyes = [[33,133,159,145],[362,263,386,374]].flatMap(([left,right,top,bottom]) => {
        const rx = Math.hypot(face[left].x-face[right].x, face[left].y-face[right].y)/2;
        const ry = Math.abs(face[bottom].y-face[top].y)/2;
        return rx > .012 && ry > .003 ? [{x:(face[left].x+face[right].x)/2,y:(face[top].y+face[bottom].y)/2,rx,ry,angle:Math.atan2(face[right].y-face[left].y,face[right].x-face[left].x)}] : [];
      });
    }
  }
  if (result.focus && hairTask.status === 'fulfilled') {
    hairTask.value.segment(image, segmentation => {
      const mask = segmentation.categoryMask;
      if (mask) result.hair = { width:mask.width, height:mask.height, pixels:mask.getAsUint8Array().slice() };
    });
  }
  return result;
}
