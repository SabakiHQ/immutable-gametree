class Draft {
  constructor(base) {
    this.base = base
    this.root = base.root

    this._passOnNodeCache = true

    this._nodeCache = new Map()
    this._idAliases = base._idAliases
    this._heightCache = base._heightCache
    this._structureHashCache = base._structureHashCache
  }

  get(id) {
    if (id == null) return null
    if (this._idAliases.has(id)) return this.get(this._idAliases.get(id))
    if (this._nodeCache.has(id)) return this._nodeCache.get(id)

    let node = this.base.get(id)
    if (node == null) {
      this._nodeCache.set(id, null)
      return null
    }

    // The node and its ancestors that haven't been copied yet

    let originals = []

    while (node != null && !this._nodeCache.has(node.id)) {
      originals.push(node)
      node = this.base.get(node.parentId)
    }

    // Copy them from the top, so that every copy can replace its original in
    // the copy of its parent

    let copy = node == null ? null : this._nodeCache.get(node.id)

    for (let original of originals.reverse()) {
      let parentCopy = copy

      copy = {
        ...original,
        data: {...original.data},
        children: [...original.children],
      }

      if (parentCopy != null) {
        let index = parentCopy.children.findIndex(
          (child) => child.id === original.id,
        )
        if (index >= 0) parentCopy.children[index] = copy
      }

      this._nodeCache.set(original.id, copy)
      if (this.root.id === original.id) this.root = copy
    }

    return copy
  }

  // Marks a subtree as gone, except for the subtree of the node `keepId`.
  _forget(top, keepId = null) {
    let stack = [top]

    while (stack.length > 0) {
      let node = stack.pop()
      if (node.id === keepId) continue

      this._nodeCache.set(node.id, null)
      for (let child of node.children) stack.push(child)
    }
  }

  _getLevel(id) {
    let level = -1
    let node = this.get(id)

    while (node != null) {
      level++
      node = this.get(node.parentId)
    }

    return level
  }

  appendNode(parentId, data, options = {}) {
    return this._appendNode(parentId, this.base.getId(), data, options)
  }

  UNSAFE_appendNodeWithId(parentId, id, data, options = {}) {
    let nodeId = this._appendNode(parentId, id, data, options)
    if (nodeId == null) return false

    if (nodeId !== id) {
      // The table belongs to the base tree until we change it.
      if (this._idAliases === this.base._idAliases) {
        this._idAliases = new Map(this._idAliases)
      }

      this._idAliases.set(id, nodeId)
    }

    return true
  }

  // Returns the id of the node that holds the data afterwards, which is not
  // `id` if it has been merged into an existing node.
  _appendNode(parentId, id, data, {disableMerging} = {}) {
    let parent = this.get(parentId)
    if (parent == null) return null

    if (!disableMerging) {
      for (let child of parent.children) {
        let mergedData = this.base.merger(child, data)
        if (mergedData == null) continue

        this.get(child.id).data = {...mergedData}
        return child.id
      }
    }

    let node = {id, data: {...data}, parentId: parent.id, children: []}
    parent.children.push(node)

    this._nodeCache.set(id, node)
    this._structureHashCache = null

    if (
      this._heightCache != null &&
      this._getLevel(parent.id) === this._heightCache - 1
    ) {
      this._heightCache++
    }

    return id
  }

  removeNode(id) {
    let node = this.get(id)
    if (node == null) return false

    let parentId = node.parentId
    if (parentId == null) throw new Error('Cannot remove root node')

    let parent = this.get(parentId)
    if (parent == null) return false

    let index = parent.children.findIndex((child) => child.id === node.id)
    if (index >= 0) parent.children.splice(index, 1)
    else return false

    this._forget(node)
    this._structureHashCache = null
    this._heightCache = null

    return true
  }

  shiftNode(id, direction) {
    if (!['left', 'right', 'main'].includes(direction)) {
      throw new Error(
        `Invalid value for direction, only 'left', 'right', or 'main' allowed`,
      )
    }

    let node = this.get(id)
    if (node == null) return null

    let {parentId} = node
    let parent = this.get(parentId)
    if (parent == null) return null

    let index = parent.children.findIndex((child) => child.id === node.id)
    if (index < 0) return null

    let newIndex = {
      left: Math.max(index - 1, 0),
      right: Math.min(index + 1, parent.children.length - 1),
      main: 0,
    }[direction]

    if (index !== newIndex) {
      let [child] = parent.children.splice(index, 1)
      parent.children.splice(newIndex, 0, child)
    }

    this._structureHashCache = null

    return newIndex
  }

  makeRoot(id) {
    if (id === this.root.id) return true

    let node = this.get(id)
    if (node == null) return false

    this._forget(this.root, node.id)

    node.parentId = null
    this.root = node

    this._passOnNodeCache = false
    this._heightCache = null
    this._structureHashCache = null

    return true
  }

  addToProperty(id, property, value) {
    let node = this.get(id)
    if (node == null) return false

    if (node.data[property] == null) {
      node.data[property] = [value]
    } else if (!node.data[property].includes(value)) {
      node.data[property] = [...node.data[property], value]
    }

    return true
  }

  removeFromProperty(id, property, value) {
    let node = this.get(id)
    if (node == null || node.data[property] == null) return false

    node.data[property] = node.data[property].filter((x) => x !== value)
    if (node.data[property].length === 0) delete node.data[property]

    return true
  }

  updateProperty(id, property, values) {
    let node = this.get(id)
    if (node == null) return false

    if (values == null || values.length === 0) delete node.data[property]
    else node.data[property] = values

    return true
  }

  removeProperty(id, property) {
    return this.updateProperty(id, property, null)
  }
}

module.exports = Draft
