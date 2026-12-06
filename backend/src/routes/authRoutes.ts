import { Router } from 'express';
import { getSchools, sendOTP, registerUser, loginUser } from '../modules/auth/authController.js';
import { getTeacherDashboardData, getParentDashboardData } from '../modules/auth/authController.js';

const router = Router();

router.get('/schools', getSchools);
router.get('/teacher/students/:schoolCode', getTeacherDashboardData);
router.get('/parent/students/:parentUniqueId', getParentDashboardData);
router.post('/send-otp', sendOTP);
router.post('/register', registerUser);
router.post('/login', loginUser);

export default router;