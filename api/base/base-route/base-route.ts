import path from 'path';
import BaseClass from '../base-class/base-class';

class BaseRoute extends BaseClass {

  constructor() {
    super();
  }

  getBasePath(fileName: string): string {
    const dirName = path.dirname(fileName);
    const relativePath = path.relative(process.cwd(), dirName);
    const basePath = `/${relativePath.split('/')[0]}/${path.basename(dirName)}`;
    return basePath;
  }
}

export default BaseRoute;