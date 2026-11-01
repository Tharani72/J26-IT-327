export interface FingerAngles {
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  little: number;
}

export interface GloveStatusPayload {
  deviceId: string;
  isConnected: boolean;
  batteryLevel: number;
  currentMode: 'idle' | 'calibrating' | 'guiding';
}

export interface PracticeAttemptPayload {
  studentId: string;
  letterId: string;
  letterChar: string;
  accuracy: number;
  sessionDurationSecs: number;
  assistanceDurationMs: number;
  muscleState: string;
  angles: FingerAngles;
}

export interface CalibrationPayload {
  deviceId: string;
  studentId: string;
  flatHandAngles: FingerAngles;
  fistAngles: FingerAngles;
}