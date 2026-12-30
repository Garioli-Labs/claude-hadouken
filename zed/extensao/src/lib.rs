use zed_extension_api as zed;

// The lessons come from the Hadouken plugin for Claude Code, already on this
// computer: this extension only finds its command line and starts it.
struct Hadouken;

fn value<'a>(env: &'a zed::EnvVars, name: &str) -> Option<&'a str> {
    env.iter()
        .find(|(key, value)| key.eq_ignore_ascii_case(name) && !value.is_empty())
        .map(|(_, value)| value.as_str())
}

// The plugin honors HADOUKEN_HOME; without it, the data folder is in the home.
fn command_line(env: &zed::EnvVars) -> Option<String> {
    let folder = match value(env, "HADOUKEN_HOME") {
        Some(folder) => folder.to_string(),
        None => {
            let home = value(env, "USERPROFILE").filter(|_| zed::current_platform().0 == zed::Os::Windows);
            format!("{}/.claude/hadouken", home.or_else(|| value(env, "HOME"))?)
        }
    };
    Some(format!("{folder}/bin/cli.mjs"))
}

impl zed::Extension for Hadouken {
    fn new() -> Self {
        Self
    }

    fn language_server_command(
        &mut self,
        _id: &zed::LanguageServerId,
        worktree: &zed::Worktree,
    ) -> zed::Result<zed::Command> {
        let env = worktree.shell_env();
        let node = worktree
            .which("node")
            .ok_or("Node.js was not found in PATH. Hadouken needs Node.js 20 or newer.")?;
        let cli = command_line(&env).ok_or("The home folder was not found.")?;
        Ok(zed::Command {
            command: node,
            args: vec![cli, "zed".into(), "servidor".into()],
            env,
        })
    }
}

zed::register_extension!(Hadouken);
