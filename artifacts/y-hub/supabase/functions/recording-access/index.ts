import {createRecordingHandler} from './handler.ts';
const get=(key:string)=>Deno.env.get(key)??'';
Deno.serve(createRecordingHandler({enabled:get('RECORDING_DELIVERY_ENABLED')==='true',supabaseUrl:get('SUPABASE_URL'),anonKey:get('SUPABASE_ANON_KEY'),serviceKey:get('SUPABASE_SERVICE_ROLE_KEY'),ticketSecret:get('RECORDING_TICKET_SECRET'),bucket:get('RECORDING_PRIVATE_BUCKET'),origins:get('YHUB_BROWSER_ORIGINS').split(',').map(s=>s.trim()).filter(Boolean)}));
