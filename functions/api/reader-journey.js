import { recordJourney } from '../_lib/insight-events.js';
export const onRequestPost=({request,env})=>recordJourney(request,env);
export function onRequestGet({request,env}){
 const active=new URL(request.url).origin==='https://mandarinita.art'&&env.JOURNEY_METRICS_ENABLED==='true'&&!!env.MANDARINITA_INBOX;
 return Response.json({active},{headers:{'Cache-Control':'no-store'}});
}
