import { Request, Response } from 'express';
import { smartGloveService } from './smartGloveService.js';

export class SmartGloveController {
  
  // GET /api/smart-glove/status
  async getStatus(req: Request, res: Response) {
    try {
      const deviceId = req.query.deviceId as string || 'glove-01';
      const status = await smartGloveService.getDeviceStatus(deviceId);
      return res.status(200).json({ success: true, data: status });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // POST /api/smart-glove/status
  async updateStatus(req: Request, res: Response) {
    try {
      const result = await smartGloveService.updateDeviceStatus(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  // POST /api/smart-glove/attempt
  async submitPracticeAttempt(req: Request, res: Response) {
    try {
      const result = await smartGloveService.recordPracticeAttempt(req.body);
      return res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  // GET /api/smart-glove/progress/:studentId
  async getProgress(req: Request, res: Response) {
    try {
      const studentId = req.params.studentId || 'kavisa-01';
      const data = await smartGloveService.getStudentProgress(studentId);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // GET /api/smart-glove/reference-angles/:signId
  async getReferenceAngles(req: Request, res: Response) {
    try {
      const signId = req.params.signId;
      const data = await smartGloveService.getSignReferenceAngles(signId);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // POST /api/smart-glove/reference-angles
  async saveReferenceAngle(req: Request, res: Response) {
    try {
      const data = await smartGloveService.saveSignReference(req.body);
      return res.status(201).json({ success: true, data });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  // GET /api/smart-glove/evaluation-stats
  async getEvaluationStats(req: Request, res: Response) {
    try {
      const data = await smartGloveService.getEvaluationStats();
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }
}

export const smartGloveController = new SmartGloveController();