// Valid OTP proof for unrelated regression scenarios, stored only in each ephemeral test database.
// End-to-end send/check and mandatory registration are exercised in registration.mjs.
import {digest} from '../server/auth.mjs';
import {phoneFingerprint} from '../server/phone.mjs';
let sequence=0;
export async function registrationFixture(db,data){
 const phone='199'+String(++sequence).padStart(8,'0'),code='654321',token=crypto.randomUUID().replaceAll('-','').repeat(2),id=await digest(token),hash=await phoneFingerprint(phone,'local',{}),time=Date.now();
 await db.prepare('INSERT INTO registration_challenges(id,phone_hash,masked,mode,provider,code_hash,nonce,expires_at,sent_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,hash,phone.slice(0,3)+'****'+phone.slice(-4),'local','local',await digest(`${id}:${hash}:${code}`),crypto.randomUUID(),time+300000,time).run();
 return {...data,phone,code,challengeId:token,consent:true};
}
