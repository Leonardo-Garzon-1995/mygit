const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

const { readObject, readObjectRaw, writeObject } = require('../src/core/objects/storage')
const Repository = require('../src/core/repository/repository')
const { objectPath } = require('../src/core/repository/paths')
const { CorruptObjectError, ObjectNotFoundError } = require('../src/errors')
const { compress } = require('../src/utils/compression')
const { setupRepo, cleanupRepo } = require('./helpers/setup')

test.beforeEach(setupRepo)
test.afterEach(cleanupRepo)

test('readObjectRaw preserves the header and binary content for full and abbreviated hashes', () => {
    const repo = Repository.open()
    const content = Buffer.from([0x00, 0xff, 0x41])
    const hash = writeObject(repo, 'blob', content)
    const expected = Buffer.concat([Buffer.from('blob 3\0'), content])

    for (const name of [hash, hash.slice(0, 6)]) {
        const raw = readObjectRaw(repo, name)
        assert.ok(Buffer.isBuffer(raw))
        assert.deepStrictEqual(raw, expected)
        assert.deepStrictEqual(readObject(repo, name), {
            header: 'blob 3',
            type: 'blob',
            size: 3,
            content
        })
    }
})

test('only the parsed read rejects an object size mismatch', () => {
    const repo = Repository.open()
    const hash = writeObject(repo, 'blob', 'hello')
    const serialized = Buffer.from('blob 5\0hi')
    fs.writeFileSync(objectPath(repo, hash), compress(serialized))

    assert.deepStrictEqual(readObjectRaw(repo, hash), serialized)
    assert.throws(() => readObject(repo, hash), CorruptObjectError)
})

test('readObjectRaw reports the requested hash for a missing object', () => {
    const repo = Repository.open()
    const hash = 'a'.repeat(40)

    assert.throws(() => readObjectRaw(repo, hash), error => {
        assert.ok(error instanceof ObjectNotFoundError)
        assert.strictEqual(error.hash, hash)
        return true
    })
})
