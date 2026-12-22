import areas from '../_shared/areas.json';
import { createTrailReportHandlers } from '../_shared/trail-report-service.mjs';

const handlers = createTrailReportHandlers(areas);

export const onRequestGet = handlers.onRequestGet;
export const onRequestPost = handlers.onRequestPost;