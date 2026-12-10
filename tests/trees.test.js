const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { setupRepo, cleanupRepo, baseDir } = require('./helpers/setup')
const { writeObject } = require('../src/core/objects/storage')
const { findEntryByPath, writeTreeObject } = require('../src/core/objects/trees')
const { InvalidHashError, InvalidObjectError, ValidationError } = require('../src/errors')

test.beforeEach(setupRepo)
test.afterEach(cleanupRepo)

const repo = { paths: { objects: path.join(baseDir, '.mygit', 'objects') } }

test('resolves entries within the directory named by each component', () => {
    const leaf = { mode: '100644', type: 'blob', name: 'file', hash: writeObject(repo, 'blob', 'one') }
    const other = { ...leaf, hash: writeObject(repo, 'blob', 'two') }
    const nested = { mode: '40000', type: 'tree', name: 'nested', hash: writeTreeObject(repo, [leaf]) }
    const sibling = { ...nested, name: 'sibling', hash: writeTreeObject(repo, [other]) }
    const parent = { ...nested, name: 'parent', hash: writeTreeObject(repo, [nested, sibling]) }
    const root = writeTreeObject(repo, [parent, other])

    assert.deepEqual(findEntryByPath(repo, root, 'file'), other)
    assert.deepEqual(findEntryByPath(repo, root, 'parent/nested'), nested)
    assert.deepEqual(findEntryByPath(repo, root, 'parent/nested/file'), leaf)
    assert.deepEqual(findEntryByPath(repo, root, 'parent/sibling/file'), other)
    for (const name of ['missing/file', 'parent/nested/missing', 'file/child']) {
        assert.equal(findEntryByPath(repo, root, name), null)
    }
})

test('validates arguments and propagates tree read errors', () => {
    const hash = writeObject(repo, 'blob', 'content')
    for (const invalid of [null, {}]) {
        assert.throws(() => findEntryByPath(invalid, hash, 'file'), ValidationError)
    }
    assert.throws(() => findEntryByPath(repo, 'invalid', 'file'), InvalidHashError)
    for (const invalid of [null, '', '/file']) {
        assert.throws(() => findEntryByPath(repo, hash, invalid), ValidationError)
    }
    assert.throws(() => findEntryByPath(repo, hash, 'file'), InvalidObjectError)
})
