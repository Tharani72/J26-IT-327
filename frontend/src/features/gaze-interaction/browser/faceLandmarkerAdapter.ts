import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import type { FacialTransformation, Landmark, BlinkBlendshapes } from '../contracts'
export interface FaceDetection {
  readonly landmarks: readonly Landmark[]
  readonly facialTransformation: FacialTransformation | null
  readonly blinkBlendshapes?: BlinkBlendshapes
  readonly poseMatrixReason?: string
}
export interface Landmarker {
  readonly modelId?: string
  detect(video: HTMLVideoElement, timestampMs: number): FaceDetection
  close(): void
}
export async function createLandmarker(options: { outputFaceBlendshapes?: boolean } = {}): Promise<Landmarker> {
  const root = `${import.meta.env.BASE_URL}gaze-assets/`
  const files = await FilesetResolver.forVisionTasks(`${root}wasm`)
  const task = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${root}face_landmarker.task`, delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1,
    outputFaceBlendshapes: options.outputFaceBlendshapes === true, outputFacialTransformationMatrixes: true,
  })
  return wrapFaceLandmarker(task)
}
/** Copies both outputs atomically; never reruns inference or reads a previous matrix. */
export function wrapFaceLandmarker(task: Pick<FaceLandmarker, 'detectForVideo' | 'close'>): Landmarker {
  return {
    modelId: 'mediapipe.face-landmarker.float16.v1.sdk0.10.32',
    detect(video, timestamp) {
      const result = task.detectForVideo(video, timestamp)
      const faces = result.faceLandmarks
      if (faces.length > 1) throw new Error('Unexpected face count from the configured detector.')
      const matrices = result.facialTransformationMatrixes
      const matrix = faces.length === 1 && matrices.length === 1 ? matrices[0] : null
      const categories=result.faceBlendshapes?.length===1?result.faceBlendshapes[0].categories:[]
      const score=(name:string)=>{const matches=categories.filter(c=>c.categoryName===name);const value=matches.length===1?matches[0].score:null;return value!==null&&Number.isFinite(value)&&value>=0&&value<=1?value:null}
      return { blinkBlendshapes:{left:score('eyeBlinkLeft'),right:score('eyeBlinkRight')}, landmarks: (faces[0] ?? []).map(({ x, y, z }) => ({ x, y, z })),
        facialTransformation: matrix ? { rows: matrix.rows, columns: matrix.columns, data: [...matrix.data], layout: 'column-major' } : null,
        ...(matrices.length > 1 ? { poseMatrixReason: 'matrix-count-mismatch' } : {}) }
    },
    close: () => task.close(),
  }
}
