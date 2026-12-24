import { recordMerchInterest } from '../_lib/insight-events.js';
export const onRequestPost=({request,env})=>recordMerchInterest(request,env);
