export const HEAD_POSE_SCHEMA_VERSION = 'omnisign.headpose.v1' as const
export const HEAD_POSE_ORDER = Object.freeze(['yawDeg', 'pitchDeg', 'rollDeg'] as const)
export type HeadPoseAngles = Readonly<Record<typeof HEAD_POSE_ORDER[number], number>>
