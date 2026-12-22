'use strict';
const assert=require('node:assert/strict');
// Shared navigation contract; consumed by both Quest UI/map/render suites.
function assertNavigation(d){
 const nav=d.querySelector('nav.top-nav[aria-label="Game navigation"]');
 assert(nav,'game navigation is available in the upper bar');
 const home=nav.querySelector('a[href="games.html"]');
 assert(home&&home.textContent.trim()==='Back','home link shows the short Back label');
 assert(home.getAttribute('aria-label')==='Back to games','home link keeps Back to games for screen readers');
 assert(home.querySelector('.top-home-badge svg path'),'home link carries a back arrow');
 const privacy=nav.querySelector('a[href="privacy.html?return=games.html"]');
 assert(privacy&&privacy.textContent.trim()==='Privacy','privacy link is in the upper bar');
 const settings=nav.querySelector('[data-adult-settings="guidance"]');
 assert(settings&&settings.textContent.trim()==='Parental settings','parental settings guidance is in the upper bar');
 assert.equal(d.querySelectorAll('a.top-home').length,1);
 assert.equal(d.querySelector('.quest-footer'),null);
 assert.equal(d.querySelector('.game-nav'),null);
}
module.exports={assertNavigation};
