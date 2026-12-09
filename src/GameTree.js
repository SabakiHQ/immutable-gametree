const Draft = require('./Draft')
const hasher = require('./hasher')

// A counter that starts above the numeric ids `root` already has.
function getCounter(root) {
  let id = null

  return () => {
    if (id == null) {
      let stack = root == null ? [] : [root]
      id = 0

      while (stack.length > 0) {
        let node = stack.pop()

        if (Number.isFinite(node.id) && node.id >= id) {
          id = Math.floor(node.id) + 1
        }

        for (let child of node.children || []) stack.push(child)
      }
    }

    return id++
  }
}

class GameTree {
  constructor({getId = null, merger = null, root = null} = {}) {
    this.getId = getId || getCounter(root)
    this.merger = merger || (() => null)

    root = {
      id: root != null && root.id != null ? root.id : this.getId(),
      data: {},
      parentId: null,
      children: [],
      ...(root || {}),
    }

    this.root = root
    this._nodeCache = new Map()
    this._idAliases = new Map()
    this._heightCache = null
    this._hashCache = null
    this._structureHashCache = null
  }

  get(id) {
    if (id == null) return null
    if (this._idAliases.has(id)) return this.get(this._idAliases.get(id))

    // undefined if we haven't looked for it yet, null if it isn't in the tree
    let node = this._nodeCache.get(id)

    if (node === undefined) {
      let stack = [this.root]

      while (stack.length > 0) {
        let candidate = stack.pop()
        this._nodeCache.set(candidate.id, candidate)

        if (candidate.id === id) {
          node = candidate
          break
        }

        for (let i = candidate.children.length - 1; i >= 0; i--) {
          stack.push(candidate.children[i])
        }
      }
    }

    if (node == null) {
      this._nodeCache.set(id, null)
      return null
    }

    for (let child of node.children) {
      this._nodeCache.set(child.id, child)
    }

    return node
  }

  *getSequence(id) {
    let node = this.get(id)
    if (node == null) return
    yield node

    while (node.children.length === 1) {
      node = node.children[0]

      this._nodeCache.set(node.id, node)
      for (let child of node.children) {
        this._nodeCache.set(child.id, child)
      }

      yield node
    }
  }

  mutate(mutator) {
    let draft = new Draft(this)

    mutator(draft)
    if (draft.root === this.root) return this

    let tree = new GameTree({
      getId: this.getId,
      merger: this.merger,
      root: draft.root,
    })

    tree.root = draft.root
    if (draft._passOnNodeCache) tree._nodeCache = draft._nodeCache
    tree._idAliases = draft._idAliases
    tree._structureHashCache = draft._structureHashCache
    tree._heightCache = draft._heightCache

    return tree
  }

  navigate(id, step, currents) {
    let node = this.get(id)

    for (let i = Math.abs(step); i > 0 && node != null; i--) {
      if (step < 0) {
        node = this.get(node.parentId)
      } else if (currents[node.id] != null) {
        node = this.get(currents[node.id])
      } else {
        node = node.children.length > 0 ? this.get(node.children[0].id) : null
      }
    }

    return node
  }

  *listNodes() {
    let stack = [this.root]

    while (stack.length > 0) {
      let node = stack.pop()
      yield node

      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i])
      }
    }
  }

  *listNodesHorizontally(startId, step) {
    if (Math.abs(step) !== 1)
      throw new Error('Invalid value for step, only -1 or 1 allowed')

    let level = this.getLevel(startId)
    let section = [...this.getSection(level)]
    let index = section.findIndex((node) => node.id === startId)

    while (section[index] != null) {
      while (0 <= index && index < section.length) {
        yield section[index]
        index += step
      }

      level += step
      section =
        step > 0
          ? [].concat(...section.map((node) => node.children))
          : [...this.getSection(level)]
      index = step > 0 ? 0 : section.length - 1
    }
  }

  *listNodesVertically(startId, step, currents) {
    if (Math.abs(step) !== 1)
      throw new Error('Invalid value for step, only -1 or 1 allowed')

    let id = startId
    let node = this.get(id)

    while (node != null) {
      yield node
      node = this.navigate(node.id, step, currents)
    }
  }

  *listCurrentNodes(currents) {
    yield* this.listNodesVertically(this.root.id, 1, currents)
  }

  *listMainNodes() {
    yield* this.listCurrentNodes({})
  }

  getLevel(id) {
    let result = -1

    for (let node of this.listNodesVertically(id, -1, {})) {
      result++
    }

    return result < 0 ? null : result
  }

  *getSection(level) {
    if (!Number.isInteger(level) || level < 0) return

    let section = [this.root]

    for (let i = 0; i < level && section.length > 0; i++) {
      section = section.flatMap((node) => node.children)
    }

    yield* section
  }

  getCurrentHeight(currents) {
    let result = 0
    let node = this.root

    while (node != null) {
      result++
      node =
        currents[node.id] == null
          ? node.children[0]
          : node.children.find((child) => child.id === currents[node.id])
    }

    return result
  }

  getHeight() {
    if (this._heightCache == null) {
      let height = 0
      let section = [this.root]

      while (section.length > 0) {
        section = section.flatMap((node) => node.children)
        height++
      }

      this._heightCache = height
    }

    return this._heightCache
  }

  // Hashes '[' + getValue(node) + ',' + the same for every child + ']'
  _hash(getValue) {
    let hash = hasher.new()
    let result = null
    let stack = [this.root]

    while (stack.length > 0) {
      let node = stack.pop()

      if (node == null) {
        result = hash(']')
        continue
      }

      hash('[' + JSON.stringify(getValue(node)) + ',')
      stack.push(null)

      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i])
      }
    }

    return result
  }

  getStructureHash() {
    if (this._structureHashCache == null) {
      this._structureHashCache = this._hash((node) => node.id)
    }

    return (this._structureHashCache >>> 0) + ''
  }

  getHash() {
    if (this._hashCache == null) {
      this._hashCache = this._hash((node) => node.data)
    }

    return (this._hashCache >>> 0) + ''
  }

  onCurrentLine(id, currents) {
    if (this.get(id) == null) return false

    for (let node of this.listNodesVertically(id, -1, {})) {
      let {parentId} = node

      if (
        parentId != null &&
        currents[parentId] !== node.id &&
        (currents[parentId] != null || this.get(parentId).children[0] !== node)
      )
        return false
    }

    return true
  }

  onMainLine(id) {
    return this.onCurrentLine(id, {})
  }

  toJSON() {
    return this.root
  }
}

module.exports = GameTree
