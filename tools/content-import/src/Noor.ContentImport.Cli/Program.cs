using System.Text;
using Noor.ContentImport.Cli;

Console.OutputEncoding = Encoding.UTF8;
return NoorContentCli.Run(args, Console.Out, Console.Error);
