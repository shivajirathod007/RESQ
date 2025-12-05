import { Router } from 'express';
import { getRoute } from '../controllers/RoutingController';
import { getHazards, createHazard, generateHazard, deleteHazard } from '../controllers/HazardController';
import { login, register } from '../controllers/AuthController';

const router = Router();

router.get('/route', (req, res, next) => {
    console.error('[Router] GET /route hit');
    getRoute(req, res);
});
router.get('/graph', require('../controllers/RoutingController').getGraph);
router.get('/hazards', getHazards);
router.post('/hazards', createHazard);
router.post('/hazards/generate', generateHazard);
router.delete('/hazards/:id', deleteHazard);

// Auth Routes
router.post('/auth/register', register);
router.post('/auth/login', login);

export default router;
