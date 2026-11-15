import { Router } from 'express';
import {
    createJobHandler,
    getJobHandler,
    listJobsHandler,
    streamJobsHandler,
    listRecurringJobsHandler,
    removeRecurringJobHandler,
    getRateLimitsHandler,
} from '../controllers/jobs.controller';

const router = Router();

router.post('/jobs', createJobHandler);
router.get('/jobs', listJobsHandler);
router.get('/jobs/stream', streamJobsHandler);
router.get('/jobs/recurring', listRecurringJobsHandler);
router.delete('/jobs/recurring/:key(*)', removeRecurringJobHandler);
router.get('/rate-limits', getRateLimitsHandler);
router.get('/jobs/:id', getJobHandler);

export default router;