import { retentionUnits } from './pattern-catalog.js';
import { mapTopics } from './platforms/leetcode-topics.js';
import { Router } from 'express';
import { DomainError, problemInput, positiveId, pageInput, uuid, revisionInput, libraryInput, captureInput, legacyInput, recentInput, placementChangeInput, goalInput } from './domain.js';

export function dataRoutes(repository) {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    if (!repository) return next(new DomainError(503, 'Database is not configured. Set DATABASE_URL and run npm run db:migrate.'));
    next();
  });
  router.get('/ready',async(_request,response)=>response.json(await repository.readiness()));
  router.get('/workspace/backup',async(_request,response)=>response.json(await repository.backup()));
  router.post('/workspace/restore',async(request,response)=>response.json(await repository.restoreBackup(request.body)));
  router.get('/attempts/removed',async(request,response)=>response.json({attempts:await repository.removedAttempts(pageInput(request.query))}));
  router.post('/attempts/:id/restore',async(request,response)=>response.json(await repository.restoreAttempt(uuid(request.params.id),revisionInput(request.body))));
  router.post('/capture/reconcile',async(request,response)=>response.json(await repository.captureStatus(captureInput(request.body))));
  router.get('/imports/legacy/:id',async(request,response)=>response.json(await repository.legacyStatus(uuid(request.params.id))));
  router.post('/imports/legacy',async(request,response)=>response.json(await repository.importLegacy(legacyInput(request.body))));
  router.post('/capture', async (request,response) => {
    const result=await repository.capture(captureInput(request.body));
    response.status(result.created ? 201 : 200).json(result);
  });
  router.post('/practice-context', async (request,response)=> {
    if(!request.body||!Array.isArray(request.body.topics)||request.body.topics.length>30||request.body.topics.some(t=>typeof t!=='string'||t.length>100))throw new DomainError(400,'Invalid problem topics.');
    const p=problemInput({url:request.body.url,title:request.body.title||'Problem',patternSlugs:mapTopics(request.body.topics||[])});
    response.json(await repository.practiceContext(p));
  });
  router.get('/retention',async(_request,response)=>response.json(await repository.retention()));
  router.get('/goal',async(_request,response)=>response.json(await repository.goal()));
  router.put('/goal',async(request,response)=>response.json(await repository.setGoal(goalInput(request.body))));
  router.put('/problems/:id/placement',async(request,response)=>{
    const {unit,manual}=placementChangeInput(request.body);
    response.json(await repository.setPlacement(positiveId(request.params.id),unit,manual));
  });
  router.get('/imports/recent/:id',async(request,response)=>response.json(await repository.recentStatus(uuid(request.params.id))));
  router.post('/imports/recent',async(request,response)=>response.json(await repository.importRecent(recentInput(request.body))));
  router.get('/pattern-problems', async (request,response) => response.json(await repository.library(libraryInput(request.query))));
  router.get('/patterns/placements', (_request,response)=>response.json({units:retentionUnits}));
  return router;
}
