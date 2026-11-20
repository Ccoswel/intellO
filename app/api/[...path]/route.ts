import {env} from 'cloudflare:workers';
import {handleAPI} from '../../../server/api.mjs';
export const dynamic='force-dynamic';
async function handle(request:Request){return handleAPI(request,env.DB,env)}
export {handle as GET,handle as POST,handle as PATCH,handle as DELETE};
