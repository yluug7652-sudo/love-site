import { call } from '../core/api.js';
import { el } from '../core/dom.js';

// This marker only selects the editor UI. Every publication is authenticated by /api/admin.
const MODE='lc-studio';
function sessionToken(){
  try { return sessionStorage.getItem(MODE)==='on' ? sessionStorage.getItem('adm') : null; }
  catch { return null; }
}
export const isStudioOwner=!!sessionToken();
export function enterStudio(token) {
  try {
    if(!token || sessionStorage.getItem('adm')!==token)return false;
    sessionStorage.setItem(MODE,'on');
    return true;
  } catch { return false; }
}
export function leaveStudio(){
  try { sessionStorage.removeItem(MODE); } catch {}
}
export const draftName = k => isStudioOwner ? 'owner-'+k : k;
export function studioBanner(container) {
  if(!isStudioOwner)return;
  container.prepend(el('div',{class:'owner-banner'},
    el('span',{text:'✦ Режим владельца · Premium без кода'}),
    el('a',{href:'/admin',text:'В админку →'})));
}
export async function publish(body) {
  if(!isStudioOwner) return call('/api/cards',{method:'POST',body,retry:1});
  const token=sessionToken();
  const result=token ? await call('/api/admin?view=create',{
    method:'POST',headers:{authorization:'Bearer '+token},
    body:{data:body.data,rid:body.rid},retry:1,
  }) : {status:401,ok:false};
  if(result.status===401 || result.data?.error==='admin_off'){
    leaveStudio();
    try { sessionStorage.removeItem('adm'); } catch {}
    return {ok:false,status:401,error:'Войдите в админку заново и продолжите черновик.'};
  }
  return result;
}
