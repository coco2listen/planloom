(() => {
  const page = figma.root.children.find(p => p.name === 'Narrow Review');
  const batch = page.findOne(n => n.name === 'Batch narrow');
  if (batch.children.length !== EXPECTED_COUNT) throw new Error('Incorrect board count ' + batch.children.length);
  const boards = [...batch.children];
  boards.forEach((ab, i) => {
    page.appendChild(ab);
    ab.x = (i % 4) * 1506;
    ab.y = Math.floor(i / 4) * 900;
    ab.primaryAxisSizingMode = 'FIXED';
  });
  batch.remove();
  const slotFills = [];
  for (const fill of page.findAll(n => n.name === 'SlotFill')) {
    const mount = fill.parent;
    const inst = mount.children.find(c => c.type === 'INSTANCE');
    if (!inst) throw new Error('SlotFill without instance ' + mount.name);
    for (const content of [...fill.children]) {
      const slotName = 'Slot/' + content.name.slice('Fill/'.length);
      const slot = inst.findOne(n => n.type === 'SLOT' && n.name === slotName);
      if (!slot) throw new Error('Missing slot ' + slotName);
      slot.children.forEach(k => { k.visible = false });
      slot.appendChild(content);
      if (slotName === 'Slot/Body') content.layoutSizingHorizontal = 'FILL';
      slotFills.push([mount.name, slotName]);
    }
    fill.remove();
    mount.primaryAxisSizingMode = 'FIXED';
    mount.counterAxisSizingMode = 'FIXED';
    mount.resize(inst.width, inst.height);
    const layer = mount.parent;
    if (layer && layer.name.startsWith('Popover layer|')) {
      const [k, v] = layer.name.split('|')[1].split('=');
      const want = k === 'top' ? Number(v) : Number(v) - mount.height;
      layer.layoutMode = 'NONE';
      mount.x = layer.width - 32 - mount.width;
      mount.y = Math.max(16, Math.min(want, layer.height - 16 - mount.height));
      layer.name = 'Popover layer';
    }
  }
  return { boards: boards.length, slotFills };
})()
