import { Router } from 'express';
import { smartGloveController } from './smartGloveController.js';

const router = Router();

// Device Status
router.get('/status', (req, res) => smartGloveController.getStatus(req, res));
router.post('/status', (req, res) => smartGloveController.updateStatus(req, res));

// Student Attempt & Progress
router.post('/attempt', (req, res) => smartGloveController.submitPracticeAttempt(req, res));
router.get('/progress/:studentId', (req, res) => smartGloveController.getProgress(req, res));

// Teacher Ground-Truth References
router.get('/reference-angles/:signId', (req, res) => smartGloveController.getReferenceAngles(req, res));
router.post('/reference-angles', (req, res) => smartGloveController.saveReferenceAngle(req, res));

// Evaluation Research Report
router.get('/evaluation-stats', (req, res) => smartGloveController.getEvaluationStats(req, res));

export default router;