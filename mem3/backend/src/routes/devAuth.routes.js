import { Router } from 'express';
import { devLogin, listDevUsers } from '../controllers/devAuth.controller.js';

const router = Router();

router.get('/users', listDevUsers);
router.post('/login', devLogin);

export default router;
