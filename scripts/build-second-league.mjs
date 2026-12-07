import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalizeDashboard} from '../dashboard-model.mjs';
import {SECOND_TARGET} from '../league-targets.mjs';
import {normalizeSecondBundle} from '../league-bundle.mjs';
import {buildWeeklySchedule} from './build-weekly-schedule.mjs';
import {generateRecommendations} from './build-recommendations.mjs';
import {scopePlayerGames} from './collect-recommendation-evidence.mjs';

export function assembleSecondBundle({rawDashboard,week,baseEvidence,history,previous=null,now=new Date()}){
 const dashboard=normalizeDashboard(rawDashboard,{expectedTarget:SECOND_TARGET});
 if(['Matchup','Roster','Market','Rules'].some(name=>dashboard.Sections[name].Status!=='ok'))throw Error('SecondLeagueIncomplete');
 const scope=scopePlayerGames(dashboard,(history?.Days??[]).flatMap(d=>d.PlayerGames??[]),{expectedTarget:SECOND_TARGET});
 let last=null;
 try{last=normalizeSecondBundle(previous).recommendations;}catch{}
 const recommendations=generateRecommendations({dashboard,evidence:{...baseEvidence,...scope},week,previous:last,now,targetIdentity:SECOND_TARGET});
 const publicDashboard=structuredClone(dashboard);
 for(const key of ['Transactions','Budget'])publicDashboard.Sections[key]={...publicDashboard.Sections[key],Status:'unavailable',RetrievedAtUtc:null,SourceUpdatedAtUtc:null,ErrorType:'NotPublished',Data:null};
 const bundle={SchemaVersion:1,Ready:true,Dashboard:publicDashboard,Weekly:week,Recommendations:recommendations};
 normalizeSecondBundle(bundle);
 return bundle;
}
async function read(input){return JSON.parse(await fs.readFile(input,'utf8'));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const input=path.resolve(process.argv[2]),folder=path.dirname(input),dataDir=path.dirname(folder);
  const rawDashboard=await read(input);normalizeDashboard(rawDashboard,{expectedTarget:SECOND_TARGET});
  const globalDashboard=normalizeDashboard(await read(path.join(dataDir,'dashboard.json')));
  if(globalDashboard.Season===SECOND_TARGET.Season)rawDashboard.Sections.Schedule=globalDashboard.Sections.Schedule;
  await buildWeeklySchedule(input,{expectedTarget:SECOND_TARGET});
  let previous;try{previous=await read(path.join(folder,'bundle.json'));}catch{}
  const [week,baseEvidence,history]=await Promise.all(['team-week-schedule.json','../recommendation-evidence.json','../recommendation-history.json'].map(n=>read(path.join(folder,n))));
  const value=assembleSecondBundle({rawDashboard,week,baseEvidence,history,previous});
  const json=JSON.stringify(value)+'\n';
  if(Buffer.byteLength(json,'utf8')>1048576)throw Error('SecondLeagueTooLarge');
  const output=path.join(dataDir,'second-league','bundle.json');
  await fs.writeFile(output+'.tmp',json,{encoding:'utf8',flag:'wx'});
  await fs.rename(output+'.tmp',output);
  console.log('Second league validated');
 }catch{console.error(JSON.stringify({ErrorType:'SecondLeagueBuildFailed'}));process.exitCode=1;}
}
