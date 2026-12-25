import { track } from '../analytics.js';
import { initCommon } from '../core/ui.js';
import { initEditor } from './editor.js';
import { initOrganizer } from './organizer.js';
import { initGuest } from './guest.js';

initCommon();
if(/^#(?:i-|j-)/.test(location.hash))initGuest();
else { track('start','invite'); track('format','invite'); initEditor(initOrganizer()); }
addEventListener('hashchange',()=>{if(document.body.classList.contains('viewer')||/^#(?:i-|j-)/.test(location.hash))location.reload();});
