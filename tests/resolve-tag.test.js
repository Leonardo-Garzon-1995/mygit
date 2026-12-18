const fs = require('node:fs')
const test = require('node:test')
const assert = require('node:assert/strict')
const { setupRepo, cleanupRepo } = require('./helpers/setup')
const Repository = require('../src/core/repository/repository')
const { objectPath, tagPath } = require('../src/core/repository/paths')
const { createTag, readTag, resolveTag } = require('../src/core/refs/tags')
const { writeObject } = require('../src/core/objects/storage')
const { compress } = require('../src/utils/compression')
const {
    ValidationError,
    InvalidReferenceError,
    InvalidObjectError,
    ObjectNotFoundError,
    CorruptObjectError
} = require('../src/errors')

let repo

test.beforeEach(() => {
    setupRepo()
    repo = Repository.open()
})
test.afterEach(cleanupRepo)

function annotate(hash, type) {
    return writeObject(repo, 'tag', `object ${hash}\ntype ${type}\ntag release\n\nRelease`)
}

test('resolveTag returns the target of a lightweight tag', () => {
    const commit = writeObject(repo, 'commit', 'initial')
    createTag(repo, 'release', commit)
    assert.equal(resolveTag(repo, 'release'), commit)
})

test('resolveTag follows an annotation while readTag returns its object hash', () => {
    const commit = writeObject(repo, 'commit', 'initial')
    const tag = annotate(commit, 'commit')
    createTag(repo, 'release', tag)
    assert.equal(resolveTag(repo, 'release'), commit)
    assert.equal(readTag(repo, 'release'), tag)
})

test('resolveTag follows nested annotations to the final target', () => {
    const commit = writeObject(repo, 'commit', 'initial')
    createTag(repo, 'release', annotate(annotate(commit, 'commit'), 'tag'))
    assert.equal(resolveTag(repo, 'release'), commit)
})

test('resolveTag accepts a blob target', () => {
    const blob = writeObject(repo, 'blob', 'contents')
    createTag(repo, 'release', annotate(blob, 'blob'))
    assert.equal(resolveTag(repo, 'release'), blob)
})

test('resolveTag preserves name validation and missing reference errors', () => {
    assert.throws(() => resolveTag(repo, 'bad..name'), ValidationError)
    assert.throws(() => resolveTag(repo, 'missing'), InvalidReferenceError)
})

test('resolveTag rejects empty and abbreviated references', () => {
    createTag(repo, 'release', '')
    assert.throws(() => resolveTag(repo, 'release'), InvalidReferenceError)
    fs.writeFileSync(tagPath(repo, 'release'), 'abcd')
    assert.throws(() => resolveTag(repo, 'release'), InvalidReferenceError)
})

test('resolveTag rejects missing and malformed object fields', () => {
    createTag(repo, 'absent', writeObject(repo, 'tag', 'type commit\n'))
    createTag(repo, 'invalid', annotate('abcd', 'commit'))
    assert.throws(() => resolveTag(repo, 'absent'), InvalidObjectError)
    assert.throws(() => resolveTag(repo, 'invalid'), InvalidObjectError)
})

test('resolveTag propagates storage errors for missing and corrupt targets', () => {
    createTag(repo, 'missing', annotate('a'.repeat(40), 'commit'))
    assert.throws(() => resolveTag(repo, 'missing'), ObjectNotFoundError)

    const blob = writeObject(repo, 'blob', 'contents')
    createTag(repo, 'corrupt', blob)
    fs.writeFileSync(objectPath(repo, blob), compress('missing header separator'))
    assert.throws(() => resolveTag(repo, 'corrupt'), CorruptObjectError)
})

test('resolveTag rejects cyclic annotations', () => {
    // Replace a stored object with an annotation pointing back to its own path.
    const hash = writeObject(repo, 'tag', 'placeholder')
    const loop = annotate(hash, 'tag')
    fs.copyFileSync(objectPath(repo, loop), objectPath(repo, hash))
    createTag(repo, 'release', hash)
    assert.throws(() => resolveTag(repo, 'release'), InvalidObjectError)
})
