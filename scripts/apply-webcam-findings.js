#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const input = args.find(arg => arg !== '--apply' && arg !== '--help');

if (!input || args.includes('--help')) {
  console.log('Usage: node scripts/apply-webcam-findings.js <findings.json> [--apply]');
  console.log('Without --apply, validates findings and prints a dry-run summary.');
  process.exitCode = input || args.includes('--help') ? 0 : 1;
} else {
  const findingsPath = path.resolve(process.cwd(), input);
  const validation = spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-webcam-findings.js'), findingsPath], { encoding: 'utf8' });
  process.stdout.write(validation.stdout || '');
  process.stderr.write(validation.stderr || '');
  if (validation.status !== 0) {
    process.exitCode = validation.status || 1;
  } else {
    try {
      const report = JSON.parse(fs.readFileSync(findingsPath, 'utf8'));
      const regions = JSON.parse(fs.readFileSync(path.join(root, 'regions.json'), 'utf8'));
      const region = regions.find(item => item.id === report.regionId);
      if (!region) throw new Error('Unknown regionId: ' + report.regionId);
      const regionPath = path.resolve(root, region.file);
      if (!regionPath.startsWith(root + path.sep)) throw new Error('Region path escapes repository: ' + region.file);
      const originalText = fs.readFileSync(regionPath, 'utf8');
      const collection = JSON.parse(originalText);
      const resultById = new Map(report.results.map(result => [result.id, result]));
      const added = [];
      const appended = [];
      const updated = [];
      for (const feature of collection.features || []) {
        const properties = feature.properties || {};
        if (properties.featureType !== 'resort') continue;
        const result = resultById.get(properties.id);
        if (!result || result.decision !== 'found') continue;
        if (Array.isArray(properties.webcams) && properties.webcams.length) {
          if (result.updateExisting === true) {
            for (const webcam of result.webcams) {
              const existing = properties.webcams.find(candidate => candidate.id === webcam.id);
              if (!existing) throw new Error(properties.id + '/' + webcam.id + ' does not match an existing webcam ID');
              if (!webcam.imageUrl) throw new Error(properties.id + '/' + webcam.id + ' update requires a verified imageUrl');
              existing.pageUrl = webcam.pageUrl;
              existing.imageUrl = webcam.imageUrl;
              if (webcam.imageClickThroughUrl !== undefined) existing.imageClickThroughUrl = webcam.imageClickThroughUrl;
              updated.push({ id: properties.id, webcamId: webcam.id });
            }
          } else {
            const existingIds = new Set(properties.webcams.map(webcam => webcam.id));
            const cleanWebcams = result.webcams.map(webcam => {
              if (existingIds.has(webcam.id)) throw new Error(properties.id + '/' + webcam.id + ' already exists; refusing to overwrite it');
              existingIds.add(webcam.id);
              const clean = {
                id: webcam.id,
                name: webcam.name.trim(),
                lat: webcam.lat,
                lng: webcam.lng,
                pageUrl: webcam.pageUrl
              };
              if (webcam.altitudeM !== undefined) clean.altitudeM = webcam.altitudeM;
              if (webcam.imageUrl !== undefined) clean.imageUrl = webcam.imageUrl;
              if (webcam.imageClickThroughUrl !== undefined) clean.imageClickThroughUrl = webcam.imageClickThroughUrl;
              return clean;
            });
            properties.webcams.push(...cleanWebcams);
            appended.push({ id: properties.id, webcams: cleanWebcams.length });
          }
          continue;
        }
        properties.webcams = result.webcams.map(webcam => {
          const clean = {
            id: webcam.id,
            name: webcam.name.trim(),
            lat: webcam.lat,
            lng: webcam.lng,
            pageUrl: webcam.pageUrl
          };
          if (webcam.altitudeM !== undefined) clean.altitudeM = webcam.altitudeM;
          if (webcam.imageUrl !== undefined) clean.imageUrl = webcam.imageUrl;
          if (webcam.imageClickThroughUrl !== undefined) clean.imageClickThroughUrl = webcam.imageClickThroughUrl;
          return clean;
        });
        added.push({ id: properties.id, webcams: properties.webcams.length });
      }
      if (added.length === 0 && appended.length === 0 && updated.length === 0) {
        console.log('No new webcam records to apply.');
      } else if (!apply) {
        console.log('Dry run. The following resorts would be updated:');
        for (const item of added) console.log('- ' + item.id + ': ' + item.webcams + ' webcam(s)');
        for (const item of appended) console.log('- ' + item.id + ': append ' + item.webcams + ' webcam(s)');
        for (const item of updated) console.log('- ' + item.id + '/' + item.webcamId + ': refresh image URL and page URL');
        console.log('Re-run with --apply to write ' + path.relative(root, regionPath) + '.');
      } else {
        const newline = originalText.includes('\r\n') ? '\r\n' : '\n';
        const outputText = JSON.stringify(collection, null, 2).replace(/\n/g, newline) + newline;
        const tempPath = regionPath + '.webcam-import.tmp';
        fs.writeFileSync(tempPath, outputText, 'utf8');
        try {
          fs.renameSync(tempPath, regionPath);
        } catch (error) {
          fs.rmSync(tempPath, { force: true });
          throw error;
        }
        console.log('Applied webcam metadata to ' + path.relative(root, regionPath) + ':');
        for (const item of added) console.log('- ' + item.id + ': ' + item.webcams + ' webcam(s)');
        for (const item of appended) console.log('- ' + item.id + ': appended ' + item.webcams + ' webcam(s)');
        for (const item of updated) console.log('- ' + item.id + '/' + item.webcamId + ': refreshed image URL and page URL');
      }
    } catch (error) {
      console.error('Could not apply webcam findings: ' + error.message);
      process.exitCode = 1;
    }
  }
}
