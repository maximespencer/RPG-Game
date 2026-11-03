import subprocess,tempfile,pathlib
root=pathlib.Path(__file__).resolve().parents[3]
bindir=pathlib.Path(subprocess.check_output(['pg_config','--bindir'],text=True).strip())
a='00000000-0000-4000-8000-000000000001';b='00000000-0000-4000-8000-000000000002';c='00000000-0000-4000-8000-000000000003'
with tempfile.TemporaryDirectory(prefix='blocking-pg-') as tmp:
    p=pathlib.Path(tmp); data=p/'data'
    subprocess.run([str(bindir/'initdb'),'-D',str(data),'-A','trust','--no-locale'],check=True,stdout=subprocess.DEVNULL)
    subprocess.run([str(bindir/'pg_ctl'),'-D',str(data),'-l',str(p/'postgres.log'),'-o',f'-F -k {tmp} -p 55439 -h ""','-w','start'],check=True,stdout=subprocess.DEVNULL)
    cmd=[str(bindir/'psql'),'-h',tmp,'-p','55439','-d','postgres','-X','-q','-t','-A','-v','ON_ERROR_STOP=1']
    def sql(s):
        r=subprocess.run(cmd,input=s,text=True,capture_output=True)
        if r.returncode: raise RuntimeError(r.stderr)
        return r.stdout
    try:
        sql('''create role anon; create role authenticated; create role service_role;
        create table public.profiles(id uuid primary key, is_deleted boolean not null default false);
        create table public.friendships(id uuid default gen_random_uuid(), requester_id uuid, addressee_id uuid, status text default 'pending');
        create unique index pair_idx on public.friendships(least(requester_id,addressee_id),greatest(requester_id,addressee_id));
        create table public.chat_messages(id bigint generated always as identity primary key,channel_id text,sender_id uuid,content text,created_at timestamptz default clock_timestamp());
        grant all on profiles, friendships, chat_messages to service_role;
        ''')
        sql((root/'server/supabase/migrations/0018_user_blocks.sql').read_text())
        sql((root/'server/supabase/migrations/0019_current_block_chat_visibility.sql').read_text())
        sql(f"insert into profiles(id) values('{a}'),('{b}'),('{c}'); insert into friendships(requester_id,addressee_id,status) values('{a}','{b}','accepted'); select block_user('{a}','{b}');")
        assert sql('select count(*) from friendships;').strip()=='0','block failed to remove friendship'
        assert sql("select count(*) from user_blocks where ended_at is null;").strip()=='1'
        sql(f"select block_user('{a}','{b}');")
        assert sql('select count(*) from user_blocks;').strip()=='1','duplicate block was not idempotent'
        for requester,addressee in [(a,b),(b,a)]:
            r=subprocess.run(cmd,input=f"insert into friendships(requester_id,addressee_id) values('{requester}','{addressee}');",text=True,capture_output=True)
            assert r.returncode and 'USER_BLOCKED' in r.stderr,'friendship bypassed block'
        sql(f"insert into chat_messages(channel_id,sender_id,content,created_at) values('general','{b}','before',now()-interval '1 hour'),('general','{b}','during',clock_timestamp()),('general','{a}','reverse',clock_timestamp()),('general','{c}','unrelated',clock_timestamp());")
        assert sql(f"select string_agg(content,',') from visible_chat_messages('{a}','general');").strip()=='unrelated,reverse'
        assert sql(f"select count(*) from visible_chat_messages('{c}','general');").strip()=='4','block hid messages from an unrelated user'
        assert sql(f"select string_agg(content,',') from visible_chat_messages('{b}','general');").strip()=='unrelated,during,before'
        sql(f"select unblock_user('{a}','{b}'); insert into chat_messages(channel_id,sender_id,content) values('general','{b}','after');")
        assert 'during' in sql(f"select content from visible_chat_messages('{a}','general');"),'unblock did not restore suppressed history'
        assert 'before' in sql(f"select content from visible_chat_messages('{a}','general');"),'unblock did not restore pre-block history'
        assert 'after' in sql(f"select content from visible_chat_messages('{a}','general');")
        assert sql('select count(*) from friendships;').strip()=='0','unblock restored friendship'
        sql(f"insert into friendships(requester_id,addressee_id) values('{b}','{a}'); select block_user('{b}','{a}');")
        assert sql('select count(*) from friendships;').strip()=='0','pending request not cleared'
        sql(f"select unblock_user('{a}','{b}');")
        assert 'during' not in sql(f"select content from visible_chat_messages('{a}','general');"),'reciprocal block was bypassed'

        for role in ['anon','authenticated']:
            assert sql(f"select has_table_privilege('{role}','user_blocks','select');").strip()=='f'
            assert sql(f"select has_function_privilege('{role}','block_user(uuid,uuid)','execute');").strip()=='f'
            assert sql(f"select has_function_privilege('{role}','visible_chat_messages(uuid,text,bigint)','execute');").strip()=='f'
        sql(f"select unblock_user('{b}','{a}');")
        # Hold the block's pair lock while a competing request attempts to insert.
        first=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        first.stdin.write(f"begin; select block_user('{a}','{b}');\n\\echo BLOCK_LOCKED\nselect pg_sleep(0.5); commit;\n");first.stdin.close()
        while 'BLOCK_LOCKED' not in first.stdout.readline():
            if first.poll() is not None: raise RuntimeError('concurrency setup failed')
        second=subprocess.run(cmd,input=f"insert into friendships(requester_id,addressee_id) values('{b}','{a}');",text=True,capture_output=True)
        first.wait(timeout=5)
        assert first.returncode==0 and second.returncode and 'USER_BLOCKED' in second.stderr,'concurrent request bypassed block'
        sql(f"update profiles set is_deleted=true where id='{a}';")
        assert sql('select count(*) from user_blocks where ended_at is null;').strip()=='0','soft deletion left an active block'
        print('PASS: migration, friendship/request cleanup, idempotency, bidirectional guards, current-block history masking/unmasking, unblock, grants, concurrent block/request, soft deletion')
    finally:
        subprocess.run([str(bindir/'pg_ctl'),'-D',str(data),'-m','immediate','-w','stop'],check=True,stdout=subprocess.DEVNULL)
