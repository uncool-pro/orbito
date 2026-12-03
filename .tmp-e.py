def edit(p, pairs):
    s=open(p,encoding='utf8',newline='').read()
    crlf='\r\n' in s
    s=s.replace('\r\n','\n')
    for a,b in pairs:
        assert a in s,(p,a[:60])
        s=s.replace(a,b,1)
    if crlf: s=s.replace('\n','\r\n')
    open(p,'w',encoding='utf8',newline='').write(s)
edit('packages/cli/src/install.ts',[
("const { on, errors, warnings, personal: launched } = resolveSatellites({","const { all, on, errors, warnings, personal: launched } = resolveSatellites({"),
("  for (const s of on) {\n    const dir","""  // what the person turned off for themselves stays installed: it is the team's, and deleting a committed file here is one
  // careless commit away from deleting it for everyone (the AI is told not to use it, see the orbito skill)
  const installing = all.filter((s) => on.includes(s) || launched.off.includes(s.id));

  for (const s of installing) {
    const dir"""),
("    result.satellites.push(s.id);","    if (on.includes(s)) result.satellites.push(s.id);"),
])
edit('packages/cli/test/update.test.ts',[
("""    it('turns off what the team chose, never the orbit, and only warns about a broken personal file', () => {
      launch({ off: ['ux-design', 'orbit'] });
      const r = run();

      expect(r.satellites).toEqual(['orbit']);""","""    it('turns off for the person what the team chose without deleting its files, never the orbit, and only warns about a broken file', () => {
      run();
      launch({ off: ['ux-design', 'orbit'] });
      const r = run();

      expect(r.satellites).toEqual(['orbit']);
      expect(r.removed).toEqual([]);
      expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v1');
      expect(manifest()['ux-design']).toMatchObject({ scope: 'team' });
      expect(read(exclude())).toBe(MINE);"""),
])
edit('satellites/orbit/skills/orbito/SKILL.md',[
("(`.orbito/satellites.local.json`, never committed).","(`.orbito/satellites.local.json`, never committed). Satellites this person switched off there stay installed for the team: do not use their skills or agents for this person's work."),
])
edit('satellites/README.md',[
(" A satellite switched off *for a person only* removes its (committed) skills from that person's `.claude/`, which shows in `git status` as deleted: do not commit it."," A satellite a person switches off for themselves (`off`) stays installed, because it is the team's: nothing is deleted, so nothing can be committed as deleted. It shows as off for them (`on: false`, `personal: 'off'`) and the `orbito` skill tells the AI not to use its skills and agents for that person. Only what was installed locally (scope `local`) is removed when it is switched off."),
])
edit('CHANGELOG.md',[
("or turn off some the team chose (never the orbit or the product trio).","or turn off some the team chose for yourself (never the orbit or the product trio; their files stay installed, because they are the team's, and Claude is told not to use them for you)."),
])
edit('satellites/orbit/skills/orbito-workspace/SKILL.md',[
("`\"off\": [\"team-research\"]}`, never committed: satellites added or turned off for this person only)","`\"off\": [\"team-research\"]}`, never committed: satellites added or turned off for this person only; a team satellite turned off this way stays installed and is only not used for this person)"),
("and removes the skills and agents of a satellite switched off.","and removes the skills and agents of a satellite the team switched off."),
])
