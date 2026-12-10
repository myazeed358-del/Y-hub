import {createRecordingReconcileHandler} from './handler.ts';
const get=(key:string)=>Deno.env.get(key)??'';
const enabled=get('RECORDING_RECONCILIATION_ENABLED')==='true';
Deno.serve(createRecordingReconcileHandler({enabled,supabaseUrl:get('SUPABASE_URL'),serviceKey:get('SUPABASE_SERVICE_ROLE_KEY'),secret:get('RECORDING_RECONCILE_SECRET'),provider:{enabled,url:get('LIVEKIT_URL'),apiKey:get('LIVEKIT_API_KEY'),apiSecret:get('LIVEKIT_API_SECRET'),s3:{endpoint:get('RECORDING_S3_ENDPOINT'),region:get('RECORDING_S3_REGION'),accessKey:'',secret:''}}}));
