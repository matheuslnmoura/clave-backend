import type { Request, Response, NextFunction } from 'express';
import BaseClass from '../../base/base-class/base-class';

interface PlatformInterface {
  platformType: string;
  platform : string
}

class PlatformMiddleware extends BaseClass {
  private platformType: PlatformInterface['platformType'] = 'web';
  private platform : PlatformInterface['platform'] = 'unknown';

  constructor() {
    super();
  }
  private parseUserAgent(userAgent?: string): void {
    if (userAgent === undefined) return;

    const mozillaRegex = /Mozilla/i;
    if (mozillaRegex.test(userAgent)) this.platformType = 'web';

    const mobilePlatforms = [
      { regex: /Android/i, platform: 'android' },
      { regex: /iPhone|iPad|iPod/i, platform: 'ios' }
    ];

    for (const mobile of mobilePlatforms) {
      if (mobile.regex.test(userAgent)) {
        this.platformType = 'mobile';
        this.platform = mobile.platform;
        break;
      }
    }

    if (this.platformType === 'web') {
      const desktopPlatforms = [
        { regex: /Windows NT/i, platform: 'windows' },
        { regex: /Macintosh|Mac OS X/i, platform: 'macos' },
        { regex: /Linux/i, platform: 'linux' }
      ];

      for (const desktop of desktopPlatforms) {
        if (desktop.regex.test(userAgent)) {
          this.platform = desktop.platform;
          break;
        }
      }
    }

  }
  middleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      const userAgent = req.headers['user-agent'];

      this.parseUserAgent(userAgent);
      req.platformType = this.platformType;
      req.platform = this.platform;

      next();
    };
  }
}

export default PlatformMiddleware;
