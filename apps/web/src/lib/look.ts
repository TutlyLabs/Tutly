export type Look = "today" | "new";

const STORAGE_KEY = "look";

export const DEFAULT_LOOK: Look =
  process.env.NEXT_PUBLIC_LOOK === "new" ? "new" : "today";

/**
 * Runs before the first paint. `?look=new` and `?look=today` choose a look for
 * this browser, `?look=` alone goes back to the default.
 */
export const LOOK_SCRIPT = `(function(){try{
var k=${JSON.stringify(STORAGE_KEY)},s=localStorage,p=new URLSearchParams(location.search).get("look");
if(p==="new"||p==="today")s.setItem(k,p);else if(p==="")s.removeItem(k);
var l=s.getItem(k);
if(l==="new"||l==="today")document.documentElement.dataset.look=l;
}catch(e){}})()`;
