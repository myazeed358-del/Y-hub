import {createRecordingCommandHandler} from './handler.ts';
const get=(key:string)=>Deno.env.get(key)??'';
const enabled=get('RECORDING_COMMANDS_ENABLED')==='true';
Deno.serve(createRecordingCommandHandler({enabled,supabaseUrl:get('SUPABASE_URL'),anonKey:get('SUPABASE_ANON_KEY'),serviceKey:get('SUPABASE_SERVICE_ROLE_KEY'),origins:get('YHUB_BROWSER_ORIGINS').split(',').map(s=>s.trim()).filter(Boolean),provider:{enabled,url:get('LIVEKIT_URL'),apiKey:get('LIVEKIT_API_KEY'),apiSecret:get('LIVEKIT_API_SECRET'),s3:{endpoint:get('RECORDING_S3_ENDPOINT'),region:get('RECORDING_S3_REGION'),accessKey:get('RECORDING_S3_ACCESS_KEY'),secret:get('RECORDING_S3_SECRET')}}}));
