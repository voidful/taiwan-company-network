/* eslint-env worker */
/* eslint-disable no-restricted-globals */
import {findRows, loadFile} from "./data";

let directory;
let generation = 0;
self.onmessage = async ({data: {url, query, limit, token}}) => {
  const current = ++generation;
  try {
    if (!directory) directory = loadFile(url, true);
    const index = await directory;
    if (current === generation) self.postMessage({token, ...findRows(index, query, limit)});
  } catch (err) {
    directory = null;
    if (current === generation) self.postMessage({token, error: err.message});
  }
};
