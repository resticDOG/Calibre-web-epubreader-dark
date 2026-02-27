const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');

const scriptContent = fs.readFileSync('./calibre-web-epubreader.user.js', 'utf8');

function runInSandbox(readerMock) {
  let loggedMessages = [];
  let warnedMessages = [];
  let appliedStyles = [];

  const mockConsole = {
    log: (msg) => loggedMessages.push(msg),
    warn: (msg) => warnedMessages.push(msg)
  };

  const mockElement = {
    setAttribute: (attr, value) => {
      appliedStyles.push({ attr, value });
    }
  };

  const mockDocument = {
    querySelector: (selector) => {
      return mockElement;
    },
    querySelectorAll: (selector) => {
      return [mockElement];
    }
  };

  let readyCallback;
  const mockJQuery = (selector) => {
    if (selector === mockDocument) {
      return {
        ready: (callback) => {
          readyCallback = callback;
        }
      };
    }
  };

  const sandbox = {
    console: mockConsole,
    document: mockDocument,
    $: mockJQuery,
    reader: readerMock
  };

  vm.createContext(sandbox);
  vm.runInContext(scriptContent, sandbox);

  if (readyCallback) {
    readyCallback();
  }

  return { loggedMessages, warnedMessages, appliedStyles };
}

test('Happy path: reader exists and is fully initialized', (t) => {
  let overrideCalled = false;
  let fontSizeCalled = false;

  const readerMock = {
    book: {
      rendition: {
        themes: {
          override: (attr, val) => {
            if (attr === 'color') overrideCalled = true;
          },
          fontSize: (val) => {
            fontSizeCalled = true;
          }
        }
      }
    }
  };

  const { loggedMessages, appliedStyles } = runInSandbox(readerMock);

  assert.ok(loggedMessages.includes('[calibre-web-dark] Launched'));
  assert.ok(appliedStyles.length > 0);
  assert.ok(overrideCalled, 'reader.book.rendition.themes.override should be called');
  assert.ok(fontSizeCalled, 'reader.book.rendition.themes.fontSize should be called');
});

test('Edge case: reader is missing', (t) => {
  try {
    const { loggedMessages, warnedMessages } = runInSandbox(undefined);
    assert.ok(loggedMessages.includes('[calibre-web-dark] Launched'));
    assert.ok(warnedMessages.some(m => m.includes('reader object not found')), 'Should log a warning message');
  } catch (e) {
    assert.fail(`Script crashed when reader was missing: ${e.message}`);
  }
});

test('Edge case: reader is partially initialized (no book)', (t) => {
  try {
    const { loggedMessages } = runInSandbox({});
    assert.ok(loggedMessages.includes('[calibre-web-dark] Launched'));
  } catch (e) {
    assert.fail(`Script crashed when reader.book was missing: ${e.message}`);
  }
});

test('Edge case: reader is partially initialized (no rendition)', (t) => {
  try {
    const { loggedMessages } = runInSandbox({ book: {} });
    assert.ok(loggedMessages.includes('[calibre-web-dark] Launched'));
  } catch (e) {
    assert.fail(`Script crashed when reader.book.rendition was missing: ${e.message}`);
  }
});
