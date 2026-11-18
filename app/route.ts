import html from '../public/index.html?raw';
export const dynamic='force-dynamic';
export function GET(){return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin'}})}
