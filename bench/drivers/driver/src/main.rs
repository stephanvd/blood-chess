use std::io::{self,BufRead};
use std::time::Instant;
use cozy_chess::Board;
fn perft_bulk(board: &Board, depth: u8) -> u64 {
    let mut nodes = 0;
    match depth {
        0 => nodes += 1,
        1 => {
            board.generate_moves(|moves| {
                nodes += moves.len() as u64;
                false
            });
        }
        _ => {
            board.generate_moves(|moves| {
                for mv in moves {
                    let mut board = board.clone();
                    board.play_unchecked(mv);
                    let child_nodes = perft_bulk(&board, depth - 1);
                    nodes += child_nodes;
                }
                false
            });
        }
    }
    nodes
}
fn main(){
 let name=std::env::args().nth(1).unwrap();
 for line in io::stdin().lock().lines(){
   let input=line.unwrap(); let (d,fen)=input.split_once(' ').unwrap();
   let depth=d.parse::<u32>().unwrap();
   let t=Instant::now();
   let n=match name.as_str(){
    "cozy"=>perft_bulk(&fen.parse().unwrap(),depth as u8),
    "giga"=>gigachess::fen::parse_fen(fen).unwrap().perft(depth),
    "shakmaty"=>{let b:shakmaty::Chess=fen.parse::<shakmaty::fen::Fen>().unwrap().into_position(shakmaty::CastlingMode::Standard).unwrap();shakmaty::perft(&b,depth)},
    _=>panic!()
   };
   let elapsed=t.elapsed().as_nanos();println!("{} {}",n,elapsed);
 }
}
