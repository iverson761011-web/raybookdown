import {SECOND_TARGET} from './league-targets.mjs';
import {normalizeDashboard} from './dashboard-model.mjs';
import {normalizeRecommendations,normalizeWeeklySchedule} from './features-model.mjs';

export function normalizeSecondBundle(raw){
 if(raw?.SchemaVersion!==1||raw.Ready!==true||Object.keys(raw).sort().join(',')!=='Dashboard,Ready,Recommendations,SchemaVersion,Weekly')throw Error('LeagueDataUnavailable');
 const dashboard=normalizeDashboard(raw.Dashboard,{expectedTarget:SECOND_TARGET});
 const weekly=normalizeWeeklySchedule(raw.Weekly);
 const recommendations=normalizeRecommendations(raw.Recommendations);
 return {dashboard,weekly,recommendations};
}
