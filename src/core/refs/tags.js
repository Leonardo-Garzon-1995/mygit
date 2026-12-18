const { isValidTagName, isValidHash } = require('../../utils/validation')
const { ValidationError, InvalidReferenceError, InvalidObjectError } = require('../../errors')
const { OBJECT_TYPES } = require('../../constants')
const { readObject } = require('../objects/storage')
const { parseTag } = require('../objects/parser')
const { tagPath } = require('../repository/paths')
const {
    createReference,
    readReference,
    updateReference,
    deleteReference,
    referenceExists,
    buildReference
} = require('./references')

// Validation

function validateTagName(tagName) {
    if (!isValidTagName(tagName)) {
        throw new ValidationError(`Invalid tag name: ${tagName}`)
    }
}

// Core 

function createTag(repo, tagName, hash) {
    validateTagName(tagName)

    createReference(tagPath(repo, tagName), hash)
}

function readTag(repo, tagName) {
    validateTagName(tagName)

    return readReference(tagPath(repo, tagName))
}

/**
 * Follow annotated tags until reaching a non-tag object.
 * @param {Repository} repo Repository containing the tag.
 * @param {string} tagName Name of the tag to resolve.
 * @returns {string} SHA-1 hash of the final object.
 * @throws {ValidationError} If the tag name is invalid.
 * @throws {InvalidReferenceError} If the reference is missing or malformed.
 * @throws {InvalidObjectError} If a target hash is absent or malformed, or tags form a cycle.
 * @throws {Error} Propagates storage errors for missing or corrupt objects.
 */
function resolveTag(repo, tagName) {
    let hash = readTag(repo, tagName)
    if (!isValidHash(hash)) {
        throw new InvalidReferenceError(`Invalid hash for tag: ${tagName}`)
    }

    const visited = new Set()
    while (!visited.has(hash)) {
        visited.add(hash)
        const { type, content } = readObject(repo, hash)
        if (type !== OBJECT_TYPES.TAG) {
            return hash
        }

        const { object } = parseTag(content)
        if (!isValidHash(object)) {
            throw new InvalidObjectError(`Invalid target in tag object: ${hash}`)
        }
        hash = object
    }

    throw new InvalidObjectError(`Cyclic tag reference: ${hash}`)
}

function updateTag(repo, tagName, hash) {
    validateTagName(tagName)

    updateReference(tagPath(repo, tagName), hash)
}

function deleteTag(repo, tagName) {
    validateTagName(tagName)

    deleteReference(tagPath(repo, tagName))
}

// Queries

function tagExists(repo, tagName) {
    validateTagName(tagName)

    return referenceExists(tagPath(repo, tagName))
}

function getTagPath(repo, tagName) {
    validateTagName(tagName)

    return tagPath(repo, tagName)
}

function getTagReference(tagName) {
    validateTagName(tagName)

    return buildReference('tags', tagName)
}

module.exports = {
    createTag,
    readTag,
    resolveTag,
    updateTag,
    deleteTag,

    tagExists,

    getTagPath,
    getTagReference,

    validateTagName
}