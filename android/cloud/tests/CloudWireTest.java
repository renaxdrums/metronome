package com.renaxdrums.metronome.cloud;

public final class CloudWireTest {
    private static int checks;
    private static void pass(boolean test) { if (!test) throw new AssertionError("check " + (checks+1)); checks++; }
    private static void fails(Runnable task) {
        try { task.run(); } catch (IllegalArgumentException expected) { checks++; return; }
        throw new AssertionError("Expected bounded rejection " + (checks+1));
    }
    public static void main(String[] args) {
        pass(CloudWire.id("Alpha-b_12"));
        pass(!CloudWire.id("bad/../id"));
        pass(!CloudWire.id("a".repeat(81)));
        fails(() -> new CloudWire.Assembly("x",0));
        fails(() -> new CloudWire.Assembly("x",CloudWire.REQUEST_LIMIT+1));
        CloudWire.Assembly one = new CloudWire.Assembly("x",3);
        fails(() -> one.chunk("wrong",1,"abc"));
        fails(() -> one.chunk("x",2,"abc"));
        fails(() -> one.chunk("x",1,""));
        fails(() -> one.chunk("x",1,"abcd"));
        fails(() -> one.finish("x",1));
        one.chunk("x",1,"abc");
        fails(() -> one.chunk("x",1,"abc"));
        pass("abc".equals(one.finish("x",2)));
        fails(() -> one.finish("wrong",2));
        String source = "x".repeat(32767)+"😀"+"tail";
        int end=CloudWire.nextEnd(source,0);
        pass(end==32767);
        CloudWire.Assembly multi=new CloudWire.Assembly("test",source.length());
        fails(() -> multi.chunk("test",1,"x".repeat(32766)));
        multi.chunk("test",1,source.substring(0,end));
        multi.chunk("test",2,source.substring(end));
        pass(source.equals(multi.finish("test",3)));
        CloudWire.Assembly split=new CloudWire.Assembly("test",source.length());
        split.chunk("test",1,source.substring(0,32768));
        fails(() -> split.chunk("test",2,source.substring(32768)));
        CloudWire.boundedJson("{\"op\":\"writeRecord\",\"args\":{\"payload\":\"{[}\\\"[]\"}}",200000,4); checks++;
        fails(() -> CloudWire.boundedJson("{[[[[[[]]]]]]]}",200000,4));
        fails(() -> CloudWire.boundedJson("{\"unterminated}",200000,4));
        fails(() -> CloudWire.boundedJson("}",200000,4));
        fails(() -> CloudWire.boundedJson("a".repeat(200001),200000,4));
        fails(() -> CloudWire.boundedJson("{}"+((char)0)+"more",200000,4));
        System.out.println("CloudWire: "+checks+" bounds and sequence checks passed");
    }
}
