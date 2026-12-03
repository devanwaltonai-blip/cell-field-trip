import {Config} from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setCodec('h264');
// Busy game footage: 23 keeps the file small enough to live in the repository and still reads clearly.
Config.setCrf(23);
Config.setOverwriteOutput(true);
