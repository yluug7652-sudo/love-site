import { initCommon, loadCardFonts } from '../core/ui.js';
import { initEditor } from './editor.js';
import { initOrganizer } from './organizer.js';
import { initGuest } from './guest.js';

initCommon();loadCardFonts();
if(/^#(?:i-|j-)/.test(location.hash))initGuest();
else initEditor(initOrganizer());
addEventListener('hashchange',()=>{if(document.body.classList.contains('viewer')||/^#(?:i-|j-)/.test(location.hash))location.reload();});
