import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {handleAPI} from '../../../server/api.mjs';
export const dynamic='force-dynamic';
async function handle(request:Request){return handleAPI(request,env.DB,await getChatGPTUser())}
export {handle as GET,handle as POST,handle as PATCH,handle as DELETE};
